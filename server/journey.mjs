import { randomBytes, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { problem } from './http-error.mjs'

const echoCode=z.string().regex(/^ECHO-[A-F0-9]{12}$/)
const caseCode=z.string().regex(/^LTV-\d{3,12}$/)
const consent=z.object({active:z.boolean()}).strict()
const linkInput=z.object({linked:z.boolean()}).strict()

export function registerJourney(app,{db,clock,guestActor,guestFor,requireActor,limit,validate,features}) {
  function requireEnabled() {
    if (!features.journey) throw problem(404,'Tính năng này chưa mở.')
  }
  async function timeline(actor,journey) {
    return (await db.query(`WITH scoped AS (
      SELECT c.id,c.code,c.created_at,q.follow_up_at FROM journey_case_links l JOIN cases c ON c.id=l.case_id
      JOIN student_journeys j ON j.id=l.journey_id AND j.active LEFT JOIN support_queue_controls q ON q.case_id=c.id WHERE l.journey_id=$1
      AND (CASE WHEN $2='teacher' THEN c.teacher_id=$3 AND c.school=$4 ELSE c.owner_id=$3 END)
      ), events AS (
      SELECT id::text AS id, code,created_at AS at,'submitted' AS kind FROM scoped
      UNION ALL SELECT 'history-'||h.id::text,s.code,h.created_at,'accepted' FROM scoped s JOIN case_history h ON h.case_id=s.id WHERE h.status='accepted'
      UNION ALL SELECT m.id::text,s.code,m.created_at,CASE WHEN m.sender_role='teacher' THEN 'reply' ELSE 'followup' END FROM scoped s JOIN messages m ON m.case_id=s.id
      UNION ALL SELECT r.message_id::text||'-answer',s.code,r.created_at,'assessment' FROM scoped s JOIN messages m ON m.case_id=s.id JOIN support_card_responses r ON r.message_id=m.id
      UNION ALL SELECT s.id::text||'-urgent-ack',s.code,u.acknowledged_at,'urgent_acknowledged' FROM scoped s JOIN urgent_support_requests u ON u.case_id=s.id WHERE u.acknowledged_at IS NOT NULL
      UNION ALL SELECT s.id::text||'-urgent-close',s.code,u.closed_at,'urgent_closed' FROM scoped s JOIN urgent_support_requests u ON u.case_id=s.id WHERE u.status='closed'
      UNION ALL SELECT s.id::text||'-follow-up',s.code,s.follow_up_at,'next_follow_up' FROM scoped s WHERE s.follow_up_at IS NOT NULL AND $2='teacher'
      ) SELECT id,code,kind,at FROM events ORDER BY at DESC,id LIMIT 150`,[journey,actor.role,actor.id,actor.school])).rows
  }
  app.get('/api/v1/guest/journey',async r=>{
    requireEnabled()
    const actor=await guestActor(db,r,clock())
    if (!actor) return {profile:null,cases:[],events:[]}
    const {rows:[profile]}=await db.query('SELECT id,echo_code AS code,active,created_at AS "createdAt" FROM student_journeys WHERE owner_id=$1',[actor.id])
    const {rows}=await db.query(`SELECT c.code,c.topic,c.status,(l.case_id IS NOT NULL) AS linked
      FROM cases c LEFT JOIN journey_case_links l ON l.case_id=c.id WHERE c.owner_id=$1 ORDER BY c.updated_at DESC LIMIT 150`,[actor.id])
    const events=profile?.active ? await timeline(actor,profile.id):[]
    return {profile:profile?{code:profile.code,active:profile.active,createdAt:profile.createdAt}:null,cases:rows,events}
  })
  app.put('/api/v1/guest/journey',async(r,reply)=>{
    requireEnabled()
    const actor=await guestFor(r)
    limit('journey:'+actor.id,20,3600000)
    const {active}=validate(consent,r.body)
    if (active) await db.query(`INSERT INTO student_journeys(id,owner_id,echo_code,created_at) VALUES ($1,$2,$3,$4)
      ON CONFLICT(owner_id) DO UPDATE SET active=true`,[randomUUID(),actor.id,'ECHO-'+randomBytes(6).toString('hex').toUpperCase(),clock()])
    else await db.query('UPDATE student_journeys SET active=false WHERE owner_id=$1',[actor.id])
    return reply.code(204).send()
  })
  app.put('/api/v1/guest/journey/cases/:code',async(r,reply)=>{
    requireEnabled()
    const actor=await guestFor(r)
    limit('journey-links:'+actor.id,35,3600000)
    const code=validate(caseCode,r.params.code)
    const {linked}=validate(linkInput,r.body)
    await db.transaction(async q=>{
      const {rows:[profile]}=await q('SELECT id FROM student_journeys WHERE owner_id=$1 AND active FOR UPDATE',[actor.id])
      if (!profile) throw problem(409,'Hãy bật Hồ sơ đồng hành trước.')
      const {rows:[item]}=await q('SELECT id FROM cases WHERE owner_id=$1 AND code=$2',[actor.id,code])
      if (!item) throw problem(404,'Không tìm thấy hồ sơ.')
      if (linked) await q(`INSERT INTO journey_case_links(case_id,journey_id,consent_source,created_at) VALUES ($1,$2,'explicit_case',$3)
        ON CONFLICT(case_id) DO NOTHING`,[item.id,profile.id,clock()])
      else await q('DELETE FROM journey_case_links WHERE case_id=$1 AND journey_id=$2',[item.id,profile.id])
    })
    return reply.code(204).send()
  })
  app.get('/api/v1/teacher/journeys',async r=>{
    requireEnabled()
    const actor=await requireActor(r,'teacher')
    const {rows}=await db.query(`SELECT j.echo_code AS code,MIN(l.created_at) AS "createdAt",MAX(c.updated_at) AS "lastAt",COUNT(*)::int AS "caseCount"
      FROM student_journeys j JOIN journey_case_links l ON l.journey_id=j.id JOIN cases c ON c.id=l.case_id
      WHERE j.active AND c.teacher_id=$1 AND c.school=$2 GROUP BY j.id ORDER BY MAX(c.updated_at) DESC,j.echo_code LIMIT 150`,[actor.id,actor.school])
    return {journeys:rows}
  })
  app.get('/api/v1/teacher/journeys/:code',async r=>{
    requireEnabled()
    const actor=await requireActor(r,'teacher')
    const code=validate(echoCode,r.params.code)
    const {rows}=await db.query(`SELECT j.id AS journey_id,c.code,c.topic,c.status,c.updated_at AS "lastAt",l.created_at AS "linkedAt",
      COALESCE(CASE p.level WHEN 1 THEN 'Ẩn danh' WHEN 2 THEN 'Chia sẻ lớp' WHEN 3 THEN 'Chủ động chia sẻ danh tính' END,c.anonymity) AS privacy
      FROM student_journeys j JOIN journey_case_links l ON l.journey_id=j.id JOIN cases c ON c.id=l.case_id
      LEFT JOIN case_privacy p ON p.case_id=c.id WHERE j.active AND j.echo_code=$1 AND c.teacher_id=$2 AND c.school=$3
      ORDER BY c.updated_at DESC,c.code LIMIT 150`,[code,actor.id,actor.school])
    if (!rows.length) throw problem(404,'Không tìm thấy hồ sơ đồng hành thuộc phạm vi phụ trách.')
    const events=await timeline(actor,rows[0].journey_id)
    return {code,cases:rows.map(({journey_id,...item})=>item),events}
  })
}
