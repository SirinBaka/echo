import { z } from 'zod'
import { problem, updateCase } from './cases.mjs'
import { publishEvent } from './notifications.mjs'

const codeSchema=z.string().regex(/^LTV-\d{3,12}$/)
const queueStates=['waiting','assigned','under_review','in_progress','completed','cancelled']
const edit=z.object({status:z.enum(queueStates.slice(2)).optional(),priority:z.number().int().min(0).max(3).nullable().optional(),
  followUpAt:z.iso.datetime().nullable().optional()}).strict().refine(value=>Object.keys(value).length>0)
export function intervalMinutes(raw, fallback, min=5, max=10080) {
  const value=Number(raw)
  return Number.isInteger(value) && value>=min && value<=max ? value : fallback
}

export function registerSmartQueue(app,{db,env,clock,requireActor,limit,validate,features,coordination}) {
  const threshold=intervalMinutes(env.SMART_QUEUE_AGING_MINUTES,1440)*60000
  const queryParams=z.object({q:z.string().trim().max(80).optional(),priority:z.coerce.number().int().min(0).max(3).optional(),
    status:z.enum(queueStates).optional(),limit:z.coerce.number().int().min(1).max(100).default(40)}).strict()
  async function teacher(r) {
    if (!features.smartQueue) throw problem(404,'Tính năng này chưa mở.')
    return requireActor(r,'teacher')
  }
  app.get('/api/v1/teacher/smart-queue',async r=>{
    const actor=await teacher(r)
    const {q='',priority,status,limit:count}=validate(queryParams,r.query)
    const now=clock()
    const {rows}=await db.query(`WITH source AS (
      SELECT c.id,c.code,c.topic,c.status AS "caseStatus",t.display_name AS teacher,
        CASE WHEN $8 AND c.teacher_id=$2 AND j.active THEN j.echo_code END AS "echoCode",
        u.status AS "urgentStatus",q.follow_up_at AS "followUpAt",q.priority AS manual,
        (SELECT MIN(m.created_at) FROM messages m WHERE m.case_id=c.id AND m.sender_role='student' AND m.read_at IS NULL) AS unread_at,
        (SELECT MIN(f.created_at) FROM safety_flags f WHERE f.case_id=c.id AND c.teacher_id=$2 AND $9
          AND f.status IN ('awaiting_review','under_review','action_required')) AS flag_at,
        c.created_at,c.updated_at,q.status AS control,q.updated_at AS handled_at,c.teacher_id
      FROM cases c LEFT JOIN accounts t ON t.id=c.teacher_id LEFT JOIN support_queue_controls q ON q.case_id=c.id
      LEFT JOIN urgent_support_requests u ON u.case_id=c.id LEFT JOIN journey_case_links l ON l.case_id=c.id
      LEFT JOIN student_journeys j ON j.id=l.journey_id WHERE c.school=$1 AND (c.teacher_id=$2 OR c.teacher_id IS NULL)
      ), current AS (
      SELECT *, COALESCE(LEAST(unread_at,flag_at,CASE WHEN "followUpAt"<=$3 THEN "followUpAt" END),created_at) AS "waitingSince",
        CASE WHEN "urgentStatus"='closed' THEN 'completed' WHEN "urgentStatus"='cancelled' THEN 'cancelled'
          WHEN "urgentStatus" IN ('submitted','awaiting_review') THEN 'waiting' WHEN "urgentStatus"='in_progress' THEN 'in_progress'
          WHEN "urgentStatus"='acknowledged' THEN 'assigned'
          WHEN control IN ('completed','cancelled') AND (unread_at IS NOT NULL OR flag_at IS NOT NULL OR "followUpAt"<=$3) AND updated_at>handled_at THEN 'in_progress'
          WHEN control IS NOT NULL THEN control WHEN teacher_id IS NULL THEN 'waiting'
          WHEN "caseStatus"='supporting' THEN 'in_progress' ELSE 'assigned' END AS state,
        CASE WHEN "urgentStatus" IN ('submitted','awaiting_review') THEN 0 WHEN manual IS NOT NULL THEN manual
          WHEN flag_at IS NOT NULL THEN 1
          WHEN "followUpAt"<=$3 OR ("caseStatus" IN ('supporting','responded') AND unread_at IS NOT NULL) THEN 2 ELSE 3 END AS base_priority
      FROM source WHERE "caseStatus" IN ('pending','accepted','supporting','directMeetingRequired')
        OR unread_at IS NOT NULL OR flag_at IS NOT NULL OR control IS NOT NULL OR "urgentStatus" IS NOT NULL
      ), ranked AS (
      SELECT *, CASE WHEN manual IS NULL AND base_priority=3 AND "waitingSince"<=$4 THEN 2 ELSE base_priority END AS priority,
        CASE WHEN "urgentStatus" IN ('submitted','awaiting_review') THEN 'urgent' WHEN manual IS NOT NULL THEN 'manual'
          WHEN flag_at IS NOT NULL THEN 'safety' WHEN "followUpAt"<=$3 THEN 'follow_up'
          WHEN base_priority=3 AND "waitingSince"<=$4 THEN 'aging' WHEN unread_at IS NOT NULL THEN 'message' ELSE 'case' END AS reason
      FROM current)
      SELECT code,topic,teacher,"caseStatus","echoCode","urgentStatus","followUpAt",flag_at IS NOT NULL AS "hasSafetyFlag",state,priority,manual,reason,"waitingSince"
      FROM ranked WHERE ($5='' OR STRPOS(LOWER(code||' '||topic||' '||COALESCE("echoCode",'')),LOWER($5))>0)
      AND ($6::int IS NULL OR priority=$6) AND ($7::text IS NULL OR state=$7)
      ORDER BY (state IN ('completed','cancelled')),priority,"waitingSince",code LIMIT $10`,
    [actor.school,actor.id,now,new Date(+now-threshold),q,priority??null,status??null,features.journey,features.safetyCenter,count])
    const {rows:[counts]}=await db.query(`SELECT COUNT(*) FILTER(WHERE c.status='pending' AND u.case_id IS NULL AND q.status IS DISTINCT FROM 'completed' AND q.status IS DISTINCT FROM 'cancelled')::int AS waiting,
      COUNT(*) FILTER(WHERE u.status IN ('submitted','awaiting_review') OR
        (q.status IS DISTINCT FROM 'completed' AND q.status IS DISTINCT FROM 'cancelled' AND (
          q.priority<=1 OR ($3 AND q.priority IS NULL AND c.teacher_id=$2 AND EXISTS(
            SELECT 1 FROM safety_flags w WHERE w.case_id=c.id AND w.status IN ('awaiting_review','under_review','action_required'))))))::int AS priority,
      COUNT(*) FILTER(WHERE u.status IN ('submitted','awaiting_review'))::int AS urgent,
      (SELECT COUNT(*)::int FROM safety_flags f JOIN cases d ON d.id=f.case_id
        WHERE $3 AND d.school=$1 AND d.teacher_id=$2 AND f.status IN ('awaiting_review','under_review','action_required')) AS safety
      FROM cases c LEFT JOIN support_queue_controls q ON q.case_id=c.id LEFT JOIN urgent_support_requests u ON u.case_id=c.id
      WHERE c.school=$1 AND (c.teacher_id=$2 OR c.teacher_id IS NULL)`,[actor.school,actor.id,features.safetyCenter])
    return {items:rows,counts}
  })
  app.post('/api/v1/teacher/smart-queue/:code/claim',async(r,reply)=>{
    const actor=await teacher(r)
    limit('queue:'+actor.id,45,60000)
    const code=validate(codeSchema,r.params.code)
    await updateCase(db,actor,code,{status:'accepted'},clock())
    await coordination.afterClaim(actor,code)
    return reply.code(204).send()
  })
  app.patch('/api/v1/teacher/smart-queue/:code',async(r,reply)=>{
    const actor=await teacher(r)
    limit('queue:'+actor.id,45,60000)
    const code=validate(codeSchema,r.params.code)
    const patch=validate(edit,r.body)
    const now=clock()
    if (patch.followUpAt && +new Date(patch.followUpAt)<=+now) throw problem(400,'Chọn mốc theo dõi trong tương lai.')
    await db.transaction(async q=>{
      const {rows:[item]}=await q('SELECT id FROM cases WHERE code=$1 AND school=$2 AND teacher_id=$3 FOR UPDATE',[code,actor.school,actor.id])
      if (!item) throw problem(404,'Hãy tiếp nhận hồ sơ trước khi điều phối.')
      const {rows:[prior]}=await q('SELECT * FROM support_queue_controls WHERE case_id=$1',[item.id])
      await q(`INSERT INTO support_queue_controls(case_id,status,priority,follow_up_at,follow_up_sent_at,updated_at) VALUES ($1,$2,$3,$4,$5,$6)
        ON CONFLICT(case_id) DO UPDATE SET status=EXCLUDED.status,priority=EXCLUDED.priority,follow_up_at=EXCLUDED.follow_up_at,
        follow_up_sent_at=EXCLUDED.follow_up_sent_at,updated_at=EXCLUDED.updated_at`,[item.id,patch.status??prior?.status??'under_review',
        patch.priority===undefined?prior?.priority??null:patch.priority,patch.followUpAt===undefined?prior?.follow_up_at??null:patch.followUpAt,
        patch.followUpAt===undefined?prior?.follow_up_sent_at??null:null,now])
      await q('INSERT INTO audit(case_id,actor_id,action,created_at) VALUES ($1,$2,$3,$4)',[item.id,actor.id,'support_queue:'+Object.keys(patch).join(','),now])
    })
    publishEvent({kind:'case',school:actor.school,teacherId:actor.id,caseCode:code})
    return reply.code(204).send()
  })
}
