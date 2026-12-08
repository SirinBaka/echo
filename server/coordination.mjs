import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { problem } from './http-error.mjs'
import { createNotification } from './notifications.mjs'

const codes=z.string().regex(/^LTV-\d{3,12}$/)
const categories=z.enum(['wellbeing','bullying','threat','safety','urgent_review'])
const safetyRules=z.object({version:z.string().regex(/^[A-Za-z0-9._-]{1,50}$/),rules:z.array(z.object({
  category:categories,phrases:z.array(z.string().trim().min(3).max(100)).min(1).max(50),
  exclude:z.array(z.string().trim().min(3).max(100)).max(50).default([]),
})).min(1).max(20)}).strict()
const recipients=z.array(z.object({id:z.string().regex(/^[a-z0-9_-]{1,50}$/),label:z.string().trim().min(1).max(120),
  school:z.string().trim().min(1).max(100)})).max(50).refine(values=>new Set(values.map(value=>value.id)).size===values.length)
const reviewStatuses=z.enum(['awaiting_review','under_review','reviewed','action_required','referred','resolved'])
const reviewInput=z.object({current:reviewStatuses,status:reviewStatuses,note:z.string().trim().max(800)}).strict()
const referralInput=z.object({destination:z.string().min(1).max(50),reason:z.enum(['specialist','follow_up','coordination']),
  confirmed:z.literal(true),key:z.uuid()}).strict()
const referralUpdate=z.object({status:z.enum(['pending_approval','cancelled'])}).strict()

function configuration(schema,value) {
  try {
    const result=schema.safeParse(JSON.parse(value??'null'))
    return result.success?result.data:null
  } catch {return null}
}
function normalize(value) {
  return ' '+value.normalize('NFD').toLowerCase().replace(/\p{M}/gu,'').replaceAll('đ','d')
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' '
}
export function matchSafetyRule(rules,text) {
  const normalized=normalize(text)
  return rules?.rules.find(rule=>!rule.exclude.some(phrase=>normalized.includes(normalize(phrase))) &&
    rule.phrases.some(phrase=>normalized.includes(normalize(phrase))))
}

export function registerCoordination(app,{db,env,clock,requireActor,limit,validate,features}) {
  const rules=features.safetyCenter&&env.SAFETY_DETECTION_ENABLED!=='0'?configuration(safetyRules,env.SAFETY_RULES_JSON):null
  const destinations=features.referrals?configuration(recipients,env.AUTHORIZED_REFERRAL_RECIPIENTS_JSON)??[]:[]
  const notifySafety=(query,record,id,now)=>record.teacher_id && createNotification(query,{
    recipientId:record.teacher_id,role:'teacher',type:'SAFETY_REVIEW_REQUIRED',caseCode:record.code,
    resourceType:'safety_review',resourceId:id,
    background:features.backgroundSupport,
    title:'Có mục cần xem xét trong Studio',dedupKey:'safety-review:'+id+':'+record.teacher_id,now,
  })
  async function screen(actor,code,{key,content}) {
    if (!rules || actor.role!=='student') return
    try {
      await db.transaction(async query=>{
        const {rows:[record]}=await query('SELECT id,code,teacher_id,answers FROM cases WHERE code=$1 AND owner_id=$2 FOR UPDATE',[code,actor.id])
        if (!record) return
        const message=content!==undefined && (await query('SELECT id,content FROM messages WHERE case_id=$1 AND sender_id=$2 AND request_key=$3',
          [record.id,actor.id,key])).rows[0]
        if (content!==undefined&&!message) return
        const source=message ? [message.content] : record.answers.filter(answer=>[
          'Điều bạn muốn chia sẻ','Điều bạn muốn người đồng hành biết trước','Lời nhắn tùy chọn',
        ].includes(answer.label)).map(answer=>answer.text)
        const rule=source.map(value=>matchSafetyRule(rules,value)).find(Boolean)
        if (!rule) return
        const now=clock()
        const {rows:[flag]}=await query(`INSERT INTO safety_flags(id,case_id,message_id,event_key,rule_version,category,status,created_at)
          VALUES ($1,$2,$3,$4,$5,$6,'awaiting_review',$7) ON CONFLICT(event_key) DO NOTHING RETURNING id`,
          [randomUUID(),record.id,message?.id??null,message?'message:'+message.id:'case:'+record.id,rules.version,rule.category,now])
        if (flag) await notifySafety(query,record,flag.id,now)
      })
    } catch {console.error('Safety review could not be queued')}
  }
  async function afterClaim(actor,code) {
    if (!rules) return
    try {
      await db.transaction(async query=>{
        const {rows}=await query(`SELECT f.id,c.code,c.teacher_id FROM safety_flags f JOIN cases c ON c.id=f.case_id
          WHERE c.code=$1 AND c.school=$2 AND c.teacher_id=$3 AND f.status='awaiting_review'`,[code,actor.school,actor.id])
        for (const flag of rows) await notifySafety(query,flag,flag.id,clock())
      })
    } catch {console.error('Safety review notification could not be queued')}
  }
  async function reviewer(r) {
    if (!features.safetyCenter) throw problem(404,'Tính năng này chưa mở.')
    return requireActor(r,'teacher')
  }
  async function referrer(r) {
    if (!features.referrals) throw problem(404,'Tính năng này chưa mở.')
    return requireActor(r,'teacher')
  }
  app.get('/api/v1/teacher/safety',async r=>{
    const actor=await reviewer(r)
    const {rows}=await db.query(`SELECT f.id,c.code AS "caseCode",f.status,f.category,f.rule_version AS "ruleVersion",f.created_at AS "createdAt",
      CASE WHEN f.message_id IS NOT NULL THEN 'letter' WHEN c.jar_id='urgent' THEN 'urgent' ELSE 'submission' END AS source,
      a.display_name AS teacher
      FROM safety_flags f JOIN cases c ON c.id=f.case_id JOIN accounts a ON a.id=c.teacher_id WHERE c.school=$1 AND c.teacher_id=$2
      ORDER BY (f.status IN ('awaiting_review','action_required')) DESC,f.created_at DESC LIMIT 200`,[actor.school,actor.id])
    return {flags:rows,rulesConfigured:Boolean(rules)}
  })
  app.patch('/api/v1/teacher/safety/:id',async(r,reply)=>{
    const actor=await reviewer(r)
    limit('safety-review:'+actor.id,45,60000)
    const {current,status,note}=validate(reviewInput,r.body)
    const id=validate(z.uuid(),r.params.id)
    await db.transaction(async query=>{
      const {rows:[flag]}=await query(`SELECT f.status FROM safety_flags f JOIN cases c ON c.id=f.case_id
        WHERE f.id=$1 AND c.school=$2 AND c.teacher_id=$3 FOR UPDATE OF c,f`,[id,actor.school,actor.id])
      if (!flag) throw problem(404,'Không tìm thấy mục được phân công.')
      if (flag.status!==current) throw problem(409,'Trạng thái đã thay đổi. Hãy tải lại.')
      if (status===current&&!note) return
      await query('UPDATE safety_flags SET status=$2 WHERE id=$1',[id,status])
      await query('INSERT INTO safety_review_history(id,flag_id,teacher_id,prior_status,status,note,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [randomUUID(),id,actor.id,current,status,note,clock()])
    })
    return reply.code(204).send()
  })
  app.get('/api/v1/teacher/safety/:id/history',async r=>{
    const actor=await reviewer(r)
    const id=validate(z.uuid(),r.params.id)
    const {rows}=await db.query(`SELECT h.prior_status AS "priorStatus",h.status,h.note,h.created_at AS "createdAt"
      FROM safety_flags f JOIN cases c ON c.id=f.case_id JOIN safety_review_history h ON h.flag_id=f.id
      WHERE f.id=$1 AND c.school=$2 AND c.teacher_id=$3 ORDER BY h.created_at DESC LIMIT 50`,[id,actor.school,actor.id])
    return {history:rows}
  })
  app.get('/api/v1/cases/:code/referrals',async r=>{
    const actor=await referrer(r)
    const caseCode=validate(codes,r.params.code)
    const {rows:[item]}=await db.query('SELECT id FROM cases WHERE code=$1 AND school=$2 AND teacher_id=$3',[caseCode,actor.school,actor.id])
    if (!item) throw problem(404,'Không tìm thấy hồ sơ được phân công.')
    const {rows}=await db.query(`SELECT p.id,p.destination_label AS "destinationLabel",p.reason,p.status,p.created_at AS "createdAt"
      FROM referral_requests p JOIN cases c ON c.id=p.case_id WHERE p.case_id=$1 AND c.teacher_id=$2 ORDER BY p.created_at DESC LIMIT 30`,[item.id,actor.id])
    return {destinations:destinations.filter(item=>item.school===actor.school).map(({id,label})=>({id,label})),requests:rows}
  })
  app.post('/api/v1/cases/:code/referrals',async(r,reply)=>{
    const actor=await referrer(r)
    limit('referral:'+actor.id,25,60000)
    const caseCode=validate(codes,r.params.code)
    const {destination,reason,key}=validate(referralInput,r.body)
    const target=destinations.find(item=>item.id===destination&&item.school===actor.school)
    if (!target) throw problem(409,'Người tiếp nhận chưa được cấu hình cho đơn vị.')
    await db.transaction(async query=>{
      const {rows:[item]}=await query('SELECT id FROM cases WHERE code=$1 AND school=$2 AND teacher_id=$3 FOR UPDATE',[caseCode,actor.school,actor.id])
      if (!item) throw problem(404,'Không tìm thấy hồ sơ được phân công.')
      const now=clock()
      const {rows:[referral]}=await query(`INSERT INTO referral_requests(id,case_id,teacher_id,destination_id,destination_label,reason,status,request_key,created_at)
        VALUES ($1,$2,$3,$4,$5,$6,'drafted',$7,$8) ON CONFLICT(case_id,teacher_id,request_key) DO NOTHING RETURNING id`,
        [randomUUID(),item.id,actor.id,target.id,target.label,reason,key,now])
      if (referral) await query('INSERT INTO referral_status_history(id,request_id,teacher_id,status,created_at) VALUES ($1,$2,$3,$4,$5)',
        [randomUUID(),referral.id,actor.id,'drafted',now])
    })
    return reply.code(204).send()
  })
  app.patch('/api/v1/cases/:code/referrals/:id',async(r,reply)=>{
    const actor=await referrer(r)
    limit('referral-update:'+actor.id,30,60000)
    const caseCode=validate(codes,r.params.code)
    const id=validate(z.uuid(),r.params.id)
    const {status}=validate(referralUpdate,r.body)
    await db.transaction(async query=>{
      const {rows:[item]}=await query(`SELECT p.status FROM referral_requests p JOIN cases c ON c.id=p.case_id
        WHERE c.code=$1 AND c.school=$2 AND c.teacher_id=$3 AND p.id=$4 FOR UPDATE OF c,p`,[caseCode,actor.school,actor.id,id])
      if (!item) throw problem(404,'Không tìm thấy đề xuất.')
      if (item.status===status) return
      if (item.status==='cancelled'||(status==='pending_approval'&&item.status!=='drafted')) throw problem(409,'Trạng thái này không còn khả dụng.')
      const now=clock()
      await query('UPDATE referral_requests SET status=$2 WHERE id=$1',[id,status])
      await query('INSERT INTO referral_status_history(id,request_id,teacher_id,status,created_at) VALUES ($1,$2,$3,$4,$5)',
        [randomUUID(),id,actor.id,status,now])
      await createNotification(query,{recipientId:actor.id,role:'teacher',type:'REFERRAL_STATUS_CHANGED',caseCode,
        resourceType:'referral',resourceId:id,
        title:'Đề xuất điều phối vừa cập nhật trạng thái',dedupKey:'referral:'+id+':'+status,now})
    })
    return reply.code(204).send()
  })
  return {screen,afterClaim}
}
