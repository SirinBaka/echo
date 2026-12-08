import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { problem } from './cases.mjs'
import { provision } from './accounts.mjs'
import { createNotification, publishEvent } from './notifications.mjs'
import { assertBookable, calendarSettings, localDate, minute } from './appointment-availability.mjs'
import { registerGardenMeetings } from './garden-meetings.mjs'
import { sendWebPushToUser } from './push.mjs'
import { articles } from '../src/data/articles.ts'
import { postcards } from '../src/data/jars.ts'

const one = result => result.rows[0]
const id = z.uuid()
const text = max => z.string().trim().min(1).max(max)
const date = z.iso.date()
const mood=z.enum(['Rất buồn','Không ổn','Bình thường','Khá tốt','Rất vui'])
const decoration=z.enum(['sage','rose','sand'])
const contentSchemas={
  article:z.object({title:text(180),description:text(500),category:text(70),color:z.enum(['blue','green','yellow','sand','rose']),minutes:z.number().int().min(1).max(60),plant:z.number().int().min(0).max(3),sections:z.array(z.tuple([text(150),text(8000)])).min(1).max(15)}).strict(),
  page:z.object({title:text(180),description:text(600),body:z.string().trim().max(12000).optional()}).strict(),
  postcard:z.object({tag:text(100),text:text(600)}).strict()
}
const slug=z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100)
const plantName=z.string().trim().max(40)
const actions=z.discriminatedUnion('action',[
  z.object({action:z.literal('mood'),mood}),
  z.object({action:z.literal('saveJournal'),id,date,mood:mood.nullable(),note:text(3000),decoration}),
  z.object({action:z.literal('deleteJournal'),id}),
  z.object({action:z.literal('plant'),id,species:z.number().int().min(0).max(5),name:plantName.optional()}),
  z.object({action:z.literal('renamePlant'),id,name:plantName}),
  z.object({action:z.literal('removePlant'),id}),
  z.object({action:z.literal('water'),id}),
  z.object({action:z.literal('decorate'),decoration:z.enum(['stones','pots'])}),
  z.object({action:z.literal('resetGarden')}),
  z.object({action:z.literal('card'),card:z.string().regex(/^[a-z0-9-]{1,100}$/),saved:z.boolean()})
])
const log=(q,actor,event,target,now)=>q('INSERT INTO staff_audit(school,actor_id,event,target,created_at) VALUES ($1,$2,$3,$4,$5)',[actor.school,actor.id,event,target,now])

async function personal(db,actor) {
  if (!actor) return {mood:null,journal:[],plants:[],decoration:'stones',cards:[]}
  const {rows}=await db.query('SELECT kind,item_key,value,updated_at FROM guest_items WHERE owner_id=$1 ORDER BY updated_at DESC,item_key',[actor.id])
  const all=kind=>rows.filter(row=>row.kind===kind).map(row=>row.value)
  const plants=rows.filter(row=>row.kind==='plant').map(row=>({...row.value,plantedAt:row.value.plantedAt??new Date(row.updated_at).toISOString()}))
    .sort((a,b)=>a.plantedAt.localeCompare(b.plantedAt)||a.id.localeCompare(b.id))
  return {mood:all('mood')[0]??null,journal:all('journal'),plants,decoration:all('garden')[0]??'stones',cards:all('postcard')}
}
async function changePersonal(db,actor,data,now) {
  const owner=actor.id
  return db.transaction(async q=>{
    await q('SELECT id FROM accounts WHERE id=$1 FOR UPDATE',[owner])
    const put=(kind,key,value)=>q('INSERT INTO guest_items VALUES($1,$2,$3,$4,$5) ON CONFLICT(owner_id,kind,item_key) DO UPDATE SET value=EXCLUDED.value,updated_at=EXCLUDED.updated_at',[owner,kind,key,JSON.stringify(value),now])
    const remove=(kind,key)=>q('DELETE FROM guest_items WHERE owner_id=$1 AND kind=$2 AND item_key=$3',[owner,kind,key])
    switch(data.action) {
      case 'mood': return put('mood',now.toISOString().slice(0,10),{id:randomUUID(),mood:data.mood,date:now.toISOString(),note:''})
      case 'saveJournal': {const {action:_action,...entry}=data;return put('journal',entry.id,entry)}
      case 'deleteJournal': return remove('journal',data.id)
      case 'plant': {
        const count=Number(one(await q("SELECT COUNT(*) AS n FROM guest_items WHERE owner_id=$1 AND kind='plant'",[owner])).n)
        if (count>=6) throw problem(409,'Khu vườn đã có đủ sáu cây.')
        return put('plant',data.id,{id:data.id,species:data.species,growthStage:0,name:data.name??'',plantedAt:now.toISOString()})
      }
      case 'water':
      case 'renamePlant': {
        const row=one(await q("SELECT value,updated_at FROM guest_items WHERE owner_id=$1 AND kind='plant' AND item_key=$2",[owner,data.id]))
        if (!row) throw problem(404,'Không tìm thấy cây.')
        const changes=data.action==='water'?{growthStage:Math.min(3,row.value.growthStage+1)}:{name:data.name}
        return put('plant',data.id,{...row.value,plantedAt:row.value.plantedAt??new Date(row.updated_at).toISOString(),...changes})
      }
      case 'removePlant': return remove('plant',data.id)
      case 'decorate': return put('garden','decor',data.decoration)
      case 'resetGarden': return q("DELETE FROM guest_items WHERE owner_id=$1 AND kind IN ('plant','garden')",[owner])
      case 'card': return data.saved ? put('postcard',data.card,data.card) : remove('postcard',data.card)
    }
  })
}
export const appointmentFields="a.id,a.code,a.status,a.note,a.type,CASE WHEN a.status IN ('confirmed','in_progress') THEN a.location END AS location,CASE WHEN a.status IN ('confirmed','in_progress') THEN a.meeting_url END AS \"meetingUrl\",a.created_at AS \"createdAt\",a.hold_until AS \"holdUntil\",a.end_reason AS \"endReason\",s.id AS \"slotId\",s.starts_at AS \"startsAt\",s.ends_at AS \"endsAt\",TO_CHAR(s.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD') AS date,TO_CHAR(s.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh','HH24:MI') AS time"
const activeAt="(a.status IN ('confirmed','in_progress') OR (a.status='pending' AND a.hold_until>$2))"
const expiredUpdate="UPDATE appointments SET status='canceled',end_reason='expired' WHERE status='pending'"
const range=z.object({from:date.optional(),to:date.optional()}).refine(({from,to})=>
  (!from&&!to)||Boolean(from&&to&&from<to&&Date.parse(to)-Date.parse(from)<=31*86400000))
const vietnamMidnight=value=>value ? new Date(value+'T00:00:00+07:00') : null
export async function expireHolds(db,now) {
  await db.query(`WITH expired AS (${expiredUpdate} AND hold_until<=$1 RETURNING id) INSERT INTO appointment_history(appointment_id,status,created_at) SELECT id,'canceled',$1 FROM expired`,[now])
}
export async function availableSlots(db,school,now,{from,to,teacherId,type}={}) {
  return (await db.query(`SELECT s.id,s.starts_at AS "startsAt",s.ends_at AS "endsAt" FROM slots s JOIN accounts t ON t.id=s.teacher_id AND t.active
    LEFT JOIN appointment_settings cfg ON cfg.teacher_id=t.id
    WHERE s.school=$1 AND s.enabled AND s.starts_at>$2 AND ($3::timestamptz IS NULL OR s.starts_at>=$3) AND ($4::timestamptz IS NULL OR s.starts_at<$4)
    AND ($5::uuid IS NULL OR s.teacher_id=$5) AND (cfg.teacher_id IS NULL OR (
      cfg.configuration->>'enabled'='true' AND s.starts_at>=$2+make_interval(mins=>(cfg.configuration->>'notice')::int)
      AND s.starts_at<(date_trunc('day',$2::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh')+make_interval(days=>(cfg.configuration->>'window')::int)
      AND ($6::text IS NULL OR cfg.configuration->>(CASE WHEN $6='Trực tiếp tại trường' THEN 'inPerson' ELSE 'online' END)='true')
      AND ((cfg.configuration->>'daily')::int=0 OR (SELECT COUNT(*) FROM appointments a JOIN slots b ON b.id=a.slot_id WHERE b.teacher_id=s.teacher_id
        AND (b.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date=(s.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AND ${activeAt})<(cfg.configuration->>'daily')::int)
    )) AND NOT EXISTS (SELECT 1 FROM appointments a JOIN slots b ON b.id=a.slot_id WHERE b.teacher_id=s.teacher_id AND ${activeAt}
      AND b.starts_at<s.ends_at+make_interval(mins=>COALESCE((cfg.configuration->>'buffer')::int,0))
      AND b.ends_at>s.starts_at-make_interval(mins=>COALESCE((cfg.configuration->>'buffer')::int,0))) ORDER BY s.starts_at LIMIT 1200`,
      [school,now,vietnamMidnight(from),vietnamMidnight(to),teacherId??null,type??null])).rows
}
export async function appointments(db,actor,asTeacher=false,{from,to,pending}={},now=new Date()) {
  if (!actor) return []
  const rows=(await db.query(`SELECT ${appointmentFields},t.display_name AS teacher,
    EXISTS(SELECT 1 FROM appointment_proposals p WHERE p.appointment_id=a.id AND p.state='pending') AS "hasProposal"
    FROM appointments a JOIN slots s ON s.id=a.slot_id JOIN accounts t ON t.id=s.teacher_id
    WHERE ${asTeacher?'s.teacher_id':'a.owner_id'}=$1 AND ($2::timestamptz IS NULL OR (s.starts_at >= $2 AND s.starts_at < $3))
    ${pending?"AND a.status='pending' AND a.hold_until>$4 ORDER BY a.hold_until,s.starts_at":'ORDER BY s.starts_at DESC'}
    LIMIT 200`,[actor.id,vietnamMidnight(from),vietnamMidnight(to),...(pending?[now]:[])])).rows
  return rows.map(row=>row.status==='pending'&&+new Date(row.holdUntil)<=+now ? {...row,status:'canceled',endReason:'expired',hasProposal:false} : row)
}
export async function book(db,actor,input,now) {
  const result=await db.transaction(async q=>{
    await q('SELECT id FROM accounts WHERE id=$1 FOR UPDATE',[actor.id])
    const prior=one(await q('SELECT id FROM appointments WHERE owner_id=$1 AND request_key=$2',[actor.id,input.key]))
    if(prior) return {id:prior.id}
    await q('SELECT t.id FROM slots s JOIN accounts t ON t.id=s.teacher_id WHERE s.id=$1 AND s.school=$2 FOR UPDATE OF t',[input.slotId,actor.school])
    const slot=one(await q("SELECT s.* FROM slots s JOIN accounts t ON t.id=s.teacher_id AND t.active WHERE s.id=$1 AND s.school=$2 AND s.enabled AND s.starts_at>$3 FOR UPDATE OF s",[input.slotId,actor.school,now]))
    if(!slot) throw problem(404,'Khung giờ đã đóng.')
    await q(`WITH expired AS (${expiredUpdate} AND slot_id=$1 AND hold_until<=$2 RETURNING id) INSERT INTO appointment_history(appointment_id,status,created_at) SELECT id,'canceled',$2 FROM expired`,[slot.id,now])
    await assertBookable(q,slot,now,input.type)
    const id=randomUUID()
    const config=await calendarSettings(q,slot.teacher_id)
    await q("INSERT INTO appointments (id,owner_id,slot_id,status,type,note,request_key,created_at,hold_until,code,location) VALUES($1,$2,$3,'pending',$4,$5,$6,$7,$8,'APT-'||$9||'-'||LPAD(nextval('appointment_code_number')::text,6,'0'),$10)",[id,actor.id,slot.id,input.type,input.note,input.key,now,new Date(Math.min(+new Date(slot.starts_at),+now+86400000)),localDate(now).slice(0,4),input.type==='Trực tiếp tại trường'?config?.location??null:null])
    await q("INSERT INTO appointment_history(appointment_id,actor_id,status,created_at,starts_at,ends_at) VALUES ($1,$2,'pending',$3,$4,$5)",[id,actor.id,now,slot.starts_at,slot.ends_at])
    await q('INSERT INTO appointment_request_mail(appointment_id,available_at) VALUES($1,$2)',[id,now])
    await createNotification(q, {
      recipientId: slot.teacher_id,
      role: 'teacher',
      type: 'NEW_APPOINTMENT_REQUEST',
      appointmentId: id,
      title: 'Có yêu cầu đặt lịch tư vấn mới',
      dedupKey: `appt-new:${id}`,
      now,
    })
    return {id,event:{kind:'appointment',school:slot.school,teacherId:slot.teacher_id,appointmentId:id}}
  })
  if(result.event){
    publishEvent(result.event)
    void sendWebPushToUser(db,process.env,result.event.teacherId,{title:'ECHORICAL',body:'Có yêu cầu đặt lịch trao đổi mới.',url:'/teacher/appointments/'+result.id,tag:'meeting-request:'+result.id},{now}).catch(()=>{})
  }
  return result.id
}
export async function changeAppointment(db,actor,id,status,now,teacher=false,message='') {
  const event=await db.transaction(async q=>{
    const owner=teacher?'s.teacher_id':'a.owner_id'
    await q('SELECT t.id FROM appointments a JOIN slots s ON s.id=a.slot_id JOIN accounts t ON t.id=s.teacher_id WHERE a.id=$1 AND '+owner+'=$2 FOR UPDATE OF t',[id,actor.id])
    const row=one(await q('SELECT a.*,s.starts_at,s.teacher_id,s.school,s.enabled FROM appointments a JOIN slots s ON s.id=a.slot_id WHERE a.id=$1 AND '+owner+'=$2 FOR UPDATE OF a',[id,actor.id]))
    if(!row) throw problem(404,'Không tìm thấy yêu cầu.')
    if(row.status===status) return
    if(+new Date(row.starts_at)<=+now || !['pending','confirmed'].includes(row.status) ||
      (row.status==='pending' && +new Date(row.hold_until)<=+now) ||
      (status==='confirmed' && (row.status!=='pending'||!row.enabled))) throw problem(409,'Yêu cầu này không thể thay đổi.')
    if(!teacher&&status==='canceled'&&row.status==='confirmed') {
      const config=await calendarSettings(q,row.teacher_id)
      if(+new Date(row.starts_at)-+now<(config?.cancelNotice??0)*minute)throw problem(409,'Đã qua thời hạn tự hủy. Bạn có thể liên hệ phòng tư vấn.')
    }
    await q('UPDATE appointments SET status=$2,end_reason=$3 WHERE id=$1',[id,status,status==='canceled'?'canceled':null])
    await q('INSERT INTO appointment_history(appointment_id,actor_id,status,created_at,message) VALUES ($1,$2,$3,$4,$5)',[id,actor.id,status,now,message||null])
    if(status==='confirmed') {
      await q('INSERT INTO appointment_reminders (appointment_id,available_at) VALUES ($1,$2) ON CONFLICT DO NOTHING',
        [id,new Date(Math.max(+now,+new Date(row.starts_at)-86400000))])
    } else {
      await q("UPDATE appointment_reminders SET result='closed',finished_at=$2 WHERE appointment_id=$1 AND finished_at IS NULL",[id,now])
      await q("UPDATE appointment_proposals SET state='closed' WHERE appointment_id=$1 AND state='pending'",[id])
    }
    if (teacher) {
      await createNotification(q, {
        recipientId: row.owner_id,
        role: 'student',
        type: status==='confirmed'?'APPOINTMENT_CONFIRMED':'APPOINTMENT_CANCELLED',
        appointmentId: id,
        title: status==='confirmed'?'Lịch tư vấn của bạn đã được xác nhận':'Yêu cầu lịch tư vấn đã bị hủy',
        dedupKey: `appt-teacher:${id}:${status}`,
        now,
      })
    } else if (status==='canceled') {
      await createNotification(q, {
        recipientId: row.teacher_id,
        role: 'teacher',
        type: 'APPOINTMENT_CANCELLED',
        appointmentId: id,
        title: 'Học sinh đã hủy một yêu cầu lịch tư vấn',
        dedupKey: `appt-student:${id}:canceled`,
        now,
      })
    }
    return {kind:'appointment',userId:row.owner_id,school:row.school,teacherId:row.teacher_id,appointmentId:id}
  })
  if(event)publishEvent(event)
}
export const bookingInput=z.object({slotId:id,type:z.enum(['Trực tiếp tại trường','Trao đổi trực tuyến']),note:z.string().trim().max(500),key:id}).strict()
export function registerOperations(app,{db,clock,guestFor,guestActor,requireActor,validate,guestSchool,gmailEnabled,appointmentMailEnabled,appointmentsEnabled=true}) {
  const guest=r=>guestFor(r)
  const admin=r=>requireActor(r,'admin')
  async function editor(r) {
    const person=await requireActor(r)
    if (!['admin','editor'].includes(person.role)) throw problem(403,'Bạn không có quyền biên tập.')
    return person
  }
  app.get('/api/v1/guest/personal',async r=>personal(db,await guestActor(db,r,clock())))
  app.post('/api/v1/guest/personal',async r=>{
    const actor=await guest(r)
    await changePersonal(db,actor,validate(actions,r.body),clock())
    return personal(db,actor)
  })
  app.get('/api/v1/guest/slots',async r=>({slots:await availableSlots(db,(await guestActor(db,r,clock()))?.school??guestSchool,clock())}))
  app.get('/api/v1/guest/appointments',async r=>({appointments:await appointments(db,await guestActor(db,r,clock()),false,{},clock())}))
  app.post('/api/v1/guest/appointments',async r=>{
    if(!appointmentsEnabled)throw problem(409,'Đang tạm ngừng nhận lịch mới.')
    return {id:await book(db,await guest(r),validate(bookingInput,r.body),clock())}
  })
  registerGardenMeetings(app,{db,clock,guestFor,guestActor,requireActor,validate,guestSchool,appointmentsEnabled,availableSlots,appointmentFields})
  app.patch('/api/v1/guest/appointments/:id',async(r,reply)=>{
    await changeAppointment(db,await guest(r),validate(id,r.params.id),'canceled',clock(),false,validate(z.string().trim().max(500).default(''),r.body?.message))
    return reply.code(204).send()
  })
  app.get('/api/v1/studio/appointments',async r=>({appointments:await appointments(db,await requireActor(r,'teacher'),true,
    validate(range.safeExtend({pending:z.literal('true').optional()}),r.query),clock())}))
  app.patch('/api/v1/studio/appointments/:id',async(r,reply)=>{
    const actor=await requireActor(r,'teacher')
    const apptId=validate(id,r.params.id)
    const nextStatus=validate(z.enum(['confirmed','canceled']),r.body?.status)
    await changeAppointment(db,actor,apptId,nextStatus,clock(),true,validate(z.string().trim().max(500).default(''),r.body?.message))
    void (async () => {
      const {rows:[row]}=await db.query('SELECT owner_id FROM appointments WHERE id=$1',[apptId])
      if (row) await sendWebPushToUser(db, process.env, row.owner_id, {
        title: 'ECHORICAL',
        body: 'Bạn có cập nhật mới về lịch tư vấn.',
        url: '/appointments/'+apptId,
        tag: `appt:${apptId}`,
      }, { now: clock() })
    })().catch(() => {})
    return reply.code(204).send()
  })
  app.get('/api/v1/teacher/templates',async r=>{
    const actor=await requireActor(r,'teacher')
    const {rows}=await db.query('SELECT id,title,body,updated_at AS "updatedAt" FROM reply_templates WHERE teacher_id=$1 ORDER BY updated_at DESC',[actor.id])
    return {templates:rows}
  })
  app.post('/api/v1/teacher/templates',async(r,reply)=>{
    const actor=await requireActor(r,'teacher')
    const data=validate(z.object({title:text(100),body:text(1500)}).strict(),r.body)
    const templateId=randomUUID()
    const now=clock()
    await db.query('INSERT INTO reply_templates(id,teacher_id,title,body,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,$5)',[templateId,actor.id,data.title,data.body,now])
    return reply.code(201).send({id:templateId,title:data.title,body:data.body,updatedAt:now})
  })
  app.patch('/api/v1/teacher/templates/:id',async(r,reply)=>{
    const actor=await requireActor(r,'teacher')
    const templateId=validate(id,r.params.id)
    const data=validate(z.object({title:text(100),body:text(1500)}).strict(),r.body)
    const res=await db.query('UPDATE reply_templates SET title=$3,body=$4,updated_at=$5 WHERE id=$1 AND teacher_id=$2 RETURNING id',[templateId,actor.id,data.title,data.body,clock()])
    if(!res.rows[0]) throw problem(404,'Không tìm thấy mẫu phản hồi.')
    return reply.code(204).send()
  })
  app.delete('/api/v1/teacher/templates/:id',async(r,reply)=>{
    const actor=await requireActor(r,'teacher')
    const templateId=validate(id,r.params.id)
    const res=await db.query('DELETE FROM reply_templates WHERE id=$1 AND teacher_id=$2 RETURNING id',[templateId,actor.id])
    if(!res.rows[0]) throw problem(404,'Không tìm thấy mẫu phản hồi.')
    return reply.code(204).send()
  })
  app.get('/api/v1/teacher/analytics',async r=>{
    const actor=await requireActor(r,'teacher')
    const scope=[actor.school,actor.id]
    const [statusRows,topicRows,avgRows,apptRows]=await Promise.all([
      db.query("SELECT status,COUNT(*)::integer AS count FROM cases WHERE school=$1 AND (teacher_id=$2 OR teacher_id IS NULL) GROUP BY status",scope),
      db.query("SELECT topic,COUNT(*)::integer AS count FROM cases WHERE school=$1 AND (teacher_id=$2 OR teacher_id IS NULL) GROUP BY topic ORDER BY count DESC,topic LIMIT 8",scope),
      db.query("SELECT AVG(EXTRACT(EPOCH FROM (m.first_reply-c.created_at))/60)::integer AS minutes, COUNT(*) FILTER (WHERE m.first_reply IS NOT NULL)::integer AS replied, COUNT(*)::integer AS total FROM cases c LEFT JOIN LATERAL (SELECT MIN(created_at) AS first_reply FROM messages WHERE case_id=c.id AND sender_role='teacher') m ON true WHERE c.school=$1 AND (c.teacher_id=$2 OR c.teacher_id IS NULL)",scope),
      db.query("SELECT a.status,COUNT(*)::integer AS count FROM appointments a JOIN slots s ON s.id=a.slot_id WHERE s.teacher_id=$1 GROUP BY a.status",[actor.id]),
    ])
    const summary=avgRows.rows[0]??{minutes:null,replied:0,total:0}
    return {
      totalCases:summary.total,
      repliedCases:summary.replied,
      avgFirstResponseMinutes:summary.minutes,
      byStatus:statusRows.rows,
      byTopic:topicRows.rows,
      appointments:apptRows.rows,
    }
  })

  app.get('/api/v1/admin/overview',async r=>{
    const actor=await admin(r)
    const school=[actor.school]
    const queries=[
      db.query("SELECT c.code,c.status,c.queue,c.teacher_id AS \"teacherId\",c.waiting_since AS \"waitingSince\",c.created_at AS \"createdAt\" FROM cases c WHERE c.school=$1 ORDER BY c.updated_at DESC LIMIT 200",school),
      db.query("SELECT id,display_name AS name,email,office_email AS \"officeEmail\",role,active FROM accounts WHERE school=$1 AND role IN ('teacher','admin','editor') ORDER BY display_name",school),
      db.query("SELECT s.id,s.enabled,s.starts_at AS \"startsAt\",s.ends_at AS \"endsAt\",s.teacher_id AS \"teacherId\", EXISTS(SELECT 1 FROM appointments a WHERE a.slot_id=s.id AND a.status IN ('confirmed','pending')) AS booked FROM slots s WHERE s.school=$1 ORDER BY s.starts_at DESC LIMIT 200",school),
      db.query("SELECT o.id,c.code,o.kind,o.reminder_hour AS hour,o.attempts,o.last_result AS result,o.sent_at AS \"sentAt\" FROM mail_outbox o JOIN cases c ON c.id=o.case_id WHERE c.school=$1 ORDER BY o.created_at DESC LIMIT 200",school),
      db.query("SELECT * FROM (SELECT event,target,created_at AS \"createdAt\",a.display_name AS actor FROM staff_audit s JOIN accounts a ON a.id=s.actor_id WHERE s.school=$1 UNION ALL SELECT s.action,c.code,s.created_at,a.display_name FROM audit s JOIN cases c ON c.id=s.case_id JOIN accounts a ON a.id=s.actor_id WHERE c.school=$1 AND a.role='teacher') operations ORDER BY \"createdAt\" DESC LIMIT 200",school),
      db.query(`SELECT (SELECT duty_teacher FROM schools WHERE id=$1) AS "dutyTeacher",
        COALESCE((SELECT jsonb_object_agg(queue,teacher_id) FROM queue_routes WHERE school=$1),'{}'::jsonb) AS routes`,school),
      db.query("SELECT status,COUNT(*)::integer AS count,COUNT(*) FILTER(WHERE waiting_since<= $2)::integer AS overdue FROM cases WHERE school=$1 GROUP BY status",[actor.school,new Date(+clock()-86400000)]),
      db.query("SELECT avg(EXTRACT(EPOCH FROM (m.first_reply-c.created_at))/60)::integer AS minutes FROM cases c JOIN LATERAL (SELECT MIN(created_at) AS first_reply FROM messages WHERE case_id=c.id AND sender_role='teacher') m ON m.first_reply IS NOT NULL WHERE c.school=$1",school)
    ]
    const [cases,staff,slots,mail,audit,settings,metrics,average]=await Promise.all(queries)
    return {cases:cases.rows,staff:staff.rows,slots:slots.rows,mail:mail.rows,audit:audit.rows,settings:settings.rows[0]??{},metrics:metrics.rows,replyMinutes:average.rows[0]?.minutes,gmailEnabled}
  })
  app.post('/api/v1/admin/staff',async (r,reply)=>{
    const actor=await admin(r)
    const fields=validate(z.object({email:z.email(),name:text(100),password:z.string().min(12).max(192),role:z.enum(['teacher','editor']),officeEmail:z.email().optional()}).strict(),r.body)
    try {
      await db.transaction(async(q)=>{
        await provision({query:q},{...fields,officeEmail:fields.role==='teacher'?fields.officeEmail:undefined,school:actor.school})
        await log(q,actor,'staff:create',fields.email,clock())
      })
    } catch(error) { if(error.code==='23505') throw problem(409,'Địa chỉ này đã được sử dụng.'); throw error }
    return reply.code(201).send({created:true})
  })
  app.patch('/api/v1/admin/staff/:id',async(r,reply)=>{
    const actor=await admin(r), staffId=validate(id,r.params.id), active=validate(z.boolean(),r.body?.active)
    await db.transaction(async q=>{
      const row=one(await q("UPDATE accounts SET active=$3 WHERE id=$1 AND school=$2 AND role IN ('teacher','editor') RETURNING id",[staffId,actor.school,active]))
      if(!row) throw problem(404,'Không tìm thấy nhân sự.')
      if(!active) await q('DELETE FROM sessions WHERE account_id=$1',[staffId])
      await log(q,actor,active?'staff:enable':'staff:disable',staffId,clock())
    })
    return reply.code(204).send()
  })
  async function teacherIn(q,actor,teacherId,office=false) {
    const row=one(await q("SELECT id FROM accounts WHERE id=$1 AND school=$2 AND role='teacher' AND active "+(office?'AND office_email IS NOT NULL':''),[teacherId,actor.school]))
    if(!row) throw problem(400,'Giáo viên không khả dụng trong đơn vị.')
  }
  app.put('/api/v1/admin/duty',async(r,reply)=>{
    const actor=await admin(r), teacherId=validate(id,r.body?.teacherId)
    await db.transaction(async q=>{
      await teacherIn(q,actor,teacherId,true)
      await q('INSERT INTO schools(id,duty_teacher) VALUES ($1,$2) ON CONFLICT(id) DO UPDATE SET duty_teacher=EXCLUDED.duty_teacher',[actor.school,teacherId])
      await log(q,actor,'duty:assign',teacherId,clock())
    })
    return reply.code(204).send()
  })
  app.put('/api/v1/admin/queue-routes/:queue',async(r,reply)=>{
    const actor=await admin(r), queue=validate(z.enum(['feedback','connection']),r.params.queue), teacherId=validate(id,r.body?.teacherId)
    await db.transaction(async q=>{
      await teacherIn(q,actor,teacherId)
      await q('INSERT INTO queue_routes(school,queue,teacher_id) VALUES ($1,$2,$3) ON CONFLICT(school,queue) DO UPDATE SET teacher_id=EXCLUDED.teacher_id',[actor.school,queue,teacherId])
      await log(q,actor,'queue:assign',queue,clock())
    })
    return reply.code(204).send()
  })
  app.put('/api/v1/admin/case-assignments/:code',async(r,reply)=>{
    const actor=await admin(r), teacherId=validate(id,r.body?.teacherId)
    const code=validate(z.string().regex(/^LTV-\d{3,12}$/),r.params.code)
    await db.transaction(async q=>{
      await teacherIn(q,actor,teacherId)
      const row=one(await q('UPDATE cases SET teacher_id=$3,updated_at=$4 WHERE code=$1 AND school=$2 RETURNING id',[code,actor.school,teacherId,clock()]))
      if(!row) throw problem(404,'Không tìm thấy hồ sơ.')
      await log(q,actor,'case:assign',code,clock())
    })
    return reply.code(204).send()
  })
  app.post('/api/v1/admin/slots',async(r,reply)=>{
    const actor=await admin(r)
    const data=validate(z.object({teacherId:id,startsAt:z.iso.datetime({offset:true}),endsAt:z.iso.datetime({offset:true})}),r.body)
    const start=new Date(data.startsAt), end=new Date(data.endsAt)
    if(+start<=+clock() || +end<=+start || +end-+start>4*3600000) throw problem(400,'Khung giờ không hợp lệ.')
    await db.transaction(async q=>{
      await teacherIn(q,actor,data.teacherId)
      await q('SELECT id FROM accounts WHERE id=$1 FOR UPDATE',[data.teacherId])
      if(one(await q('SELECT id FROM slots WHERE teacher_id=$1 AND starts_at<$3 AND ends_at>$2 AND enabled',[data.teacherId,start,end]))) throw problem(409,'Khung giờ trùng lịch.')
      const slotId=randomUUID()
      await q('INSERT INTO slots(id,school,teacher_id,starts_at,ends_at) VALUES ($1,$2,$3,$4,$5)',[slotId,actor.school,data.teacherId,start,end])
      await log(q,actor,'slot:create',slotId,clock())
    })
    return reply.code(201).send({created:true})
  })
  app.get('/api/v1/admin/slots',async r=>{
    const actor=await admin(r)
    const {from,to,teacherId}=validate(range.safeExtend({teacherId:id.optional()}),r.query)
    const {rows}=await db.query(`SELECT s.id,s.teacher_id AS "teacherId",s.starts_at AS "startsAt", s.ends_at AS "endsAt",
      CASE WHEN a.status='confirmed' THEN 'booked' WHEN a.status='pending' THEN 'held'
        WHEN s.enabled AND t.active AND s.starts_at>$2 THEN 'open' ELSE 'closed' END AS state
      FROM slots s JOIN accounts t ON t.id=s.teacher_id
      LEFT JOIN appointments a ON a.slot_id=s.id AND ${activeAt}
      WHERE s.school=$1 AND ($3::timestamptz IS NULL OR (s.starts_at >= $3 AND s.starts_at < $4))
        AND ($5::uuid IS NULL OR s.teacher_id=$5) ORDER BY s.starts_at LIMIT 500`,
      [actor.school,clock(),vietnamMidnight(from),vietnamMidnight(to),teacherId??null])
    return {slots:rows}
  })
  app.get('/api/v1/admin/appointment-reminders',async r=>{
    const actor=await admin(r)
    const {rows}=await db.query(`SELECT o.appointment_id AS id,o.result,o.attempts,s.starts_at AS "startsAt",t.display_name AS teacher
      FROM appointment_reminders o JOIN appointments a ON a.id=o.appointment_id JOIN slots s ON s.id=a.slot_id
      JOIN accounts t ON t.id=s.teacher_id WHERE s.school=$1 ORDER BY s.starts_at DESC LIMIT 200`,[actor.school])
    return {enabled:gmailEnabled&&appointmentMailEnabled,reminders:rows}
  })
  app.delete('/api/v1/admin/slots/:id',async(r,reply)=>{
    const actor=await admin(r), slotId=validate(id,r.params.id)
    await db.transaction(async q=>{
      if(!one(await q('SELECT id FROM slots WHERE id=$1 AND school=$2 FOR UPDATE',[slotId,actor.school]))) throw problem(404,'Không tìm thấy khung giờ.')
      if(one(await q('SELECT id FROM appointments a WHERE slot_id=$1 AND '+activeAt,[slotId,clock()]))) throw problem(409,'Khung giờ đang có người đặt.')
      await q('UPDATE slots SET enabled=false WHERE id=$1',[slotId])
      await log(q,actor,'slot:close',slotId,clock())
    })
    return reply.code(204).send()
  })
  app.post('/api/v1/admin/mail/:id/retry',async(r,reply)=>{
    const actor=await admin(r), mailId=validate(id,r.params.id)
    await db.transaction(async q=>{
      const row=one(await q("UPDATE mail_outbox o SET available_at=$2 WHERE o.id=$1 AND o.sent_at IS NULL AND o.last_result='retry' AND EXISTS(SELECT 1 FROM cases c WHERE c.id=o.case_id AND c.school=$3) RETURNING o.id",[mailId,clock(),actor.school]))
      if(!row) throw problem(409,'Email chưa thể thử lại.')
      await log(q,actor,'mail:retry',mailId,clock())
    })
    return reply.code(204).send()
  })
  app.get('/api/v1/content',async()=>{
    const {rows}=await db.query("SELECT DISTINCT ON(kind,slug) kind,slug,content FROM content_revisions WHERE school=$1 AND published_at IS NOT NULL ORDER BY kind,slug,published_at DESC,version DESC",[guestSchool])
    const merged=(base,kind)=>Object.values(Object.fromEntries([...base,...rows.filter(r=>r.kind===kind).map(r=>[r.slug,{...r.content,slug:r.slug}])]))
    const community=(await db.query("SELECT m.public_text AS text FROM moderation_items m JOIN cases c ON c.id=m.case_id WHERE c.school=$1 AND m.status='published' ORDER BY m.updated_at DESC LIMIT 40",[guestSchool])).rows
    return {articles:merged(articles.map(a=>[a.slug,a]),'article'),postcards:merged(postcards.map((p,i)=>[String(i),{...p,slug:String(i)}]),'postcard'),pages:Object.fromEntries(rows.filter(r=>r.kind==='page').map(r=>[r.slug,r.content])),community}
  })
  app.get('/api/v1/admin/content',async r=>{
    const actor=await editor(r)
    return {revisions:(await db.query('SELECT id,kind,slug,version,content,published_at AS "publishedAt" FROM content_revisions WHERE school=$1 ORDER BY created_at DESC LIMIT 200',[actor.school])).rows}
  })
  app.post('/api/v1/admin/content',async(r,reply)=>{
    const actor=await editor(r)
    const data=validate(z.object({kind:z.enum(['article','page','postcard']),slug,content:z.unknown()}).strict(),r.body)
    const body=validate(contentSchemas[data.kind],data.content)
    const id=randomUUID()
    await db.transaction(async q=>{
      await q('INSERT INTO schools(id) VALUES ($1) ON CONFLICT DO NOTHING',[actor.school])
      await q('SELECT id FROM schools WHERE id=$1 FOR UPDATE',[actor.school])
      await q('INSERT INTO content_revisions(id,school,kind,slug,version,content,actor_id,created_at) SELECT $1,$2,$3,$4,COALESCE(MAX(version),0)+1,$5,$6,$7 FROM content_revisions WHERE school=$2 AND kind=$3 AND slug=$4',
        [id,actor.school,data.kind,data.slug,JSON.stringify(body),actor.id,clock()])
      await log(q,actor,'content:draft',data.slug,clock())
    })
    return reply.code(201).send({id})
  })
  app.post('/api/v1/admin/content/:id/publish',async(r,reply)=>{
    const actor=await editor(r), revision=validate(id,r.params.id)
    await db.transaction(async q=>{
      const row=one(await q('UPDATE content_revisions SET published_at=$2 WHERE id=$1 AND school=$3 RETURNING slug',[revision,clock(),actor.school]))
      if(!row) throw problem(404,'Không tìm thấy phiên bản.')
      await log(q,actor,'content:publish',row.slug,clock())
    })
    return reply.code(204).send()
  })
  app.get('/api/v1/admin/moderation',async r=>{
    const actor=await editor(r)
    return {items:(await db.query("SELECT c.code,m.status,m.public_text AS \"publicText\",m.submission_text AS \"submissionText\" FROM moderation_items m JOIN cases c ON c.id=m.case_id WHERE c.school=$1 ORDER BY m.updated_at DESC LIMIT 200",[actor.school])).rows}
  })
  app.put('/api/v1/admin/moderation/:code',async(r,reply)=>{
    const actor=await editor(r)
    const caseCode=validate(z.string().regex(/^LTV-\d{3,12}$/),r.params.code)
    const data=validate(z.discriminatedUnion('status',[z.object({status:z.literal('published'),text:text(1500)}),z.object({status:z.literal('rejected')})]),r.body)
    await db.transaction(async q=>{
      const row=one(await q('UPDATE moderation_items SET status=$3,public_text=$4,updated_at=$5 WHERE case_id=(SELECT id FROM cases WHERE code=$1 AND school=$2) RETURNING case_id',
        [caseCode,actor.school,data.status,data.text??null,clock()]))
      if(!row) throw problem(404,'Không tìm thấy bài cần duyệt.')
      await log(q,actor,'moderation:'+data.status,caseCode,clock())
    })
    return reply.code(204).send()
  })
}

