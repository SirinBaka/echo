import { z } from 'zod'
import { createCase, problem } from './cases.mjs'
import { createNotification, publishEvent } from './notifications.mjs'
import { intervalMinutes } from './smart-queue.mjs'

const requestInput=z.object({key:z.uuid(),message:z.string().trim().max(1200).optional()}).strict()
const caseCode=z.string().regex(/^LTV-\d{3,12}$/)
const update=z.object({status:z.enum(['awaiting_review','acknowledged','in_progress','closed','cancelled'])}).strict()
const steps={
  submitted:['awaiting_review','acknowledged','cancelled'],
  awaiting_review:['acknowledged','cancelled'],
  acknowledged:['in_progress','closed','cancelled'],
  in_progress:['closed','cancelled'],
  closed:[],cancelled:[],
}
const responseFields=`c.code,u.status,c.created_at AS "createdAt",u.acknowledged_at AS "acknowledgedAt",u.closed_at AS "closedAt"`

export function registerUrgentSupport(app,{db,clock,env,guestActor,guestFor,requireActor,limit,validate,features,coordination}) {
  const email=env.URGENT_TEACHER_EMAIL?.trim().toLowerCase()
  const reminderMs=intervalMinutes(env.URGENT_REMINDER_MINUTES,30)*60000
  const enabled=Boolean(features.urgentSupport&&email)
  function requireEnabled() {
    if (!enabled) throw problem(404,'Yêu cầu hỗ trợ gấp chưa mở.')
  }
  async function list(actor) {
    requireEnabled()
    const {rows}=await db.query(`SELECT ${responseFields} FROM urgent_support_requests u JOIN cases c ON c.id=u.case_id
      WHERE c.owner_id=$1 ORDER BY c.created_at DESC,c.code LIMIT 30`,[actor.id])
    return {requests:rows}
  }
  async function submit(r,reply,actor) {
    requireEnabled()
    limit('urgent-student:'+actor.id,8,3600000)
    limit('urgent-network:'+r.ip,40,3600000)
    const {key,message}=validate(requestInput,r.body)
    const {rows:[existing]}=await db.query(`SELECT ${responseFields} FROM urgent_support_requests u JOIN cases c ON c.id=u.case_id
      WHERE c.owner_id=$1 AND c.request_key=$2`,[actor.id,key])
    if (existing) return reply.code(200).send(existing)
    const {rows:[teacher]}=await db.query("SELECT id FROM accounts WHERE email=$1 AND school=$2 AND role='teacher' AND active",[email,actor.school])
    if (!teacher) throw problem(503,'Kênh hỗ trợ gấp chưa có người phụ trách được cấu hình. Hãy mở mục trợ giúp ngay nếu bạn đang gặp nguy hiểm.')
    const now=clock()
    const {code,created}=await createCase(db,actor,'urgent',{message},key,now,{journey:features.journey,
      urgent:{teacherId:teacher.id,remindAt:new Date(+now+reminderMs),background:features.backgroundSupport}})
    if (message) await coordination.screen(actor,code,{key})
    const {rows:[result]}=await db.query(`SELECT ${responseFields} FROM urgent_support_requests u JOIN cases c ON c.id=u.case_id
      WHERE c.owner_id=$1 AND c.code=$2`,[actor.id,code])
    return reply.code(created?201:200).send(result)
  }
  app.get('/api/v1/guest/urgent-support',async r=>{
    requireEnabled()
    const actor=await guestActor(db,r,clock())
    return actor ? list(actor) : {requests:[]}
  })
  app.post('/api/v1/guest/urgent-support',async(r,reply)=>{requireEnabled();return submit(r,reply,await guestFor(r))})
  async function change(actor,code,status) {
    const now=clock()
    const row=await db.transaction(async q=>{
      const teacher=actor.role==='teacher'
      const {rows:[item]}=await q(`SELECT c.id,c.owner_id,c.teacher_id,c.school,u.status,u.acknowledged_at FROM cases c JOIN urgent_support_requests u ON u.case_id=c.id
        WHERE c.code=$1 AND c.school=$2 AND ${teacher?'c.teacher_id':'c.owner_id'}=$3 FOR UPDATE OF c,u`,[code,actor.school,actor.id])
      if (!item) throw problem(404,'Không tìm thấy yêu cầu được cấp quyền.')
      if (status===item.status) return null
      if (!steps[item.status].includes(status) || (!teacher && (status!=='cancelled' || item.acknowledged_at))) {
        throw problem(409,'Không thể chuyển yêu cầu sang trạng thái này.')
      }
      const final=status==='closed'||status==='cancelled'
      await q(`UPDATE urgent_support_requests SET status=$2,acknowledged_at=COALESCE(acknowledged_at,$3),closed_at=$4,
        next_reminder_at=CASE WHEN $5 THEN NULL ELSE next_reminder_at END,updated_at=$6 WHERE case_id=$1`,
        [item.id,status,status==='acknowledged'?now:null,final?now:null,final||status==='acknowledged',now])
      if (status==='acknowledged' || final) await q(`UPDATE mail_outbox SET sent_at=$2,last_result='closed'
        WHERE case_id=$1 AND kind='urgent_reminder' AND sent_at IS NULL`,[item.id,now])
      await q('INSERT INTO audit(case_id,actor_id,action,created_at) VALUES ($1,$2,$3,$4)',[item.id,actor.id,'urgent:'+item.status+':'+status,now])
      if (teacher) await createNotification(q,{recipientId:item.owner_id,role:'student',type:status==='acknowledged'?'URGENT_SUPPORT_ACKNOWLEDGED':'URGENT_SUPPORT_UPDATED',
        title:status==='acknowledged'?'Giáo viên đã tiếp nhận yêu cầu của bạn':'Yêu cầu hỗ trợ có cập nhật',
        caseCode:code,resourceType:'urgent_support',resourceId:item.id,dedupKey:'urgent-status:'+item.id+':'+status,now,background:features.backgroundSupport})
      return item
    })
    if (row) publishEvent({kind:'case',userId:row.owner_id,school:row.school,teacherId:row.teacher_id,caseCode:code})
  }
  app.patch('/api/v1/guest/urgent-support/:code',async(r,reply)=>{
    requireEnabled()
    const actor=await guestFor(r)
    const {status}=validate(z.object({status:z.literal('cancelled')}).strict(),r.body)
    await change(actor,validate(caseCode,r.params.code),status)
    return reply.code(204).send()
  })
  app.patch('/api/v1/teacher/urgent-support/:code',async(r,reply)=>{
    requireEnabled()
    const actor=await requireActor(r,'teacher')
    limit('urgent-review:'+actor.id,45,60000)
    const {status}=validate(update,r.body)
    await change(actor,validate(caseCode,r.params.code),status)
    return reply.code(204).send()
  })
  return {enabled}
}
