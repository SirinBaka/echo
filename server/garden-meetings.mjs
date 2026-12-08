import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { problem } from './http-error.mjs'
import { createNotification, publishEvent } from './notifications.mjs'
import { sendWebPushToUser } from './push.mjs'
import { assertBookable, calendarSettings, dayMs, defaults, formats, localDate, materializeSchedule, midnight, one, schedulePreview, settingsSchema } from './appointment-availability.mjs'

const uuid=z.uuid()
const note=z.string().trim().max(500)
const dates=z.object({from:z.iso.date(),to:z.iso.date(),teacherId:uuid.optional(),type:z.enum(formats).optional()}).refine(x=>x.from<x.to&&Date.parse(x.to)-Date.parse(x.from)<=62*dayMs)
const videoUrl=z.string().trim().url().max(500).refine(value=>{
  const url=new URL(value)
  return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&
    (url.hostname==='meet.google.com'||url.hostname==='teams.microsoft.com'||url.hostname==='zoom.us'||url.hostname.endsWith('.zoom.us'))
})
const transition=z.discriminatedUnion('action',[
  z.object({action:z.literal('propose'),slotId:uuid,message:note.default('')}),
  z.object({action:z.enum(['accept','decline']),proposalId:uuid}),
  z.object({action:z.enum(['reject','start','complete','no_show']),message:note.default('')}),
  z.object({action:z.literal('details'),location:z.string().trim().max(200).optional(),meetingUrl:videoUrl.nullable().optional()}),
])
const teacherMoves={
  reject:{from:['pending'],to:'rejected',title:'Giáo viên đã từ chối yêu cầu đặt lịch'},
  start:{from:['confirmed'],to:'in_progress',title:'Cuộc trao đổi đã bắt đầu'},
  complete:{from:['confirmed','in_progress'],to:'completed',title:'Cuộc trao đổi đã hoàn thành'},
  no_show:{from:['confirmed','in_progress'],to:'no_show',title:'Cuộc trao đổi được ghi nhận không tham dự'},
}

async function managed(q,actor,id,teacher,lock=false) {
  if(!actor)throw problem(404,'Không tìm thấy lịch hẹn.')
  const where='a.id=$1 AND s.school=$2 AND '+(teacher?'s.teacher_id=$3':'a.owner_id=$3')
  if(lock) await q('SELECT t.id FROM appointments a JOIN slots s ON s.id=a.slot_id JOIN accounts t ON t.id=s.teacher_id WHERE '+where+' FOR UPDATE OF t',[id,actor.school,actor.id])
  const row=one(await q('SELECT a.*,s.starts_at,s.ends_at,s.school,s.teacher_id FROM appointments a JOIN slots s ON s.id=a.slot_id WHERE '+where+(lock?' FOR UPDATE OF a':''),[id,actor.school,actor.id]))
  if(!row)throw problem(404,'Không tìm thấy lịch hẹn.')
  return row
}

async function appointmentDetail(db,actor,id,teacher,now,fields) {
  await managed(db.query,actor,id,teacher)
  const [result,history,proposal]=await Promise.all([
    db.query('SELECT '+fields+',s.teacher_id AS "teacherId",t.display_name AS teacher FROM appointments a JOIN slots s ON s.id=a.slot_id JOIN accounts t ON t.id=s.teacher_id WHERE a.id=$1',[id]),
    db.query('SELECT status,message,created_at AS "createdAt",starts_at AS "startsAt",ends_at AS "endsAt" FROM appointment_history WHERE appointment_id=$1 ORDER BY id DESC LIMIT 50',[id]),
    db.query('SELECT p.id,p.initiated_by AS "initiatedBy",p.message,s.starts_at AS "startsAt",s.ends_at AS "endsAt" FROM appointment_proposals p JOIN slots s ON s.id=p.slot_id WHERE p.appointment_id=$1 AND p.state=$2',[id,'pending']),
  ])
  const item=one(result)
  if(item.status==='pending'&&+new Date(item.holdUntil)<=+now){item.status='canceled';item.endReason='expired'}
  if(!teacher&&!['confirmed','in_progress'].includes(item.status)){delete item.meetingUrl;delete item.location}
  return {item,history:history.rows.reverse(),proposal:['confirmed','pending'].includes(item.status)?one(proposal)??null:null}
}

async function applyAction(db,actor,id,teacher,input,now) {
  const event=await db.transaction(async q=>{
    const row=await managed(q,actor,id,teacher,true)
    const active=['pending','confirmed'].includes(row.status)&&+new Date(row.starts_at)>+now&&(row.status!=='pending'||+new Date(row.hold_until)>+now)
    const log=(status,message=null,slot=null)=>q('INSERT INTO appointment_history(appointment_id,actor_id,status,message,created_at,starts_at,ends_at) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,actor.id,status,message,now,slot?.starts_at??null,slot?.ends_at??null])
    const record=async(title,version)=>{
      await createNotification(q,{recipientId:teacher?row.owner_id:row.teacher_id,role:teacher?'student':'teacher',
        type:'APPOINTMENT_UPDATED',appointmentId:id,title,dedupKey:'meeting:'+id+':'+version,now})
      return {kind:'appointment',userId:row.owner_id,school:row.school,teacherId:row.teacher_id,appointmentId:id}
    }
    if(input.action==='propose'){
      if(!active||input.slotId===row.slot_id)throw problem(409,'Không thể đề xuất khung giờ này.')
      const slot=one(await q('SELECT * FROM slots WHERE id=$1 AND teacher_id=$2 AND enabled AND starts_at>$3',[input.slotId,row.teacher_id,now]))
      if(!slot)throw problem(409,'Khung giờ mới không còn khả dụng.')
      await assertBookable(q,slot,now,row.type,id)
      const proposalId=randomUUID()
      await q("UPDATE appointment_proposals SET state='closed' WHERE appointment_id=$1 AND state='pending'",[id])
      await q("INSERT INTO appointment_proposals VALUES($1,$2,$3,$4,$5,'pending',$6)",[proposalId,id,slot.id,teacher?'teacher':'student',input.message,now])
      await log('reschedule_requested',input.message,slot)
      return record('Có đề xuất đổi lịch trao đổi',proposalId)
    }
    if(input.action==='accept'||input.action==='decline'){
      if(!active)throw problem(409,'Cuộc hẹn đã hết hiệu lực.')
      const proposal=one(await q("SELECT * FROM appointment_proposals WHERE id=$1 AND appointment_id=$2 AND state='pending' AND initiated_by<>$3",[input.proposalId,id,teacher?'teacher':'student']))
      if(!proposal)throw problem(409,'Đề xuất không còn hiệu lực.')
      if(input.action==='accept') {
        const slot=one(await q('SELECT * FROM slots WHERE id=$1 AND teacher_id=$2 AND enabled AND starts_at>$3 FOR UPDATE',[proposal.slot_id,row.teacher_id,now]))
        if(!slot)throw problem(409,'Khung giờ mới không còn khả dụng. Lịch cũ vẫn được giữ.')
        await assertBookable(q,slot,now,row.type,id)
        await q("WITH expired AS (UPDATE appointments SET status='canceled',end_reason='expired' WHERE slot_id=$1 AND status='pending' AND hold_until<=$2 RETURNING id) INSERT INTO appointment_history(appointment_id,status,created_at) SELECT id,'canceled',$2 FROM expired",[slot.id,now])
        await q("UPDATE appointments SET slot_id=$2,status='confirmed' WHERE id=$1",[id,slot.id])
        await q("INSERT INTO appointment_reminders(appointment_id,available_at) VALUES($1,$2) ON CONFLICT(appointment_id) DO UPDATE SET generation=appointment_reminders.generation+1,available_at=EXCLUDED.available_at,attempts=0,lease_id=NULL,finished_at=NULL,result='pending'",
          [id,new Date(Math.max(+now,+new Date(slot.starts_at)-dayMs))])
      }
      const accepted=input.action==='accept'
      await q('UPDATE appointment_proposals SET state=$2 WHERE id=$1',[proposal.id,accepted?'accepted':'declined'])
      await log(accepted?'rescheduled':'reschedule_declined')
      return record(accepted?'Lịch trao đổi đã được đổi':'Đề xuất đổi lịch đã bị từ chối',proposal.id+':'+input.action)
    }
    if(!teacher)throw problem(403,'Chỉ giáo viên phụ trách được thực hiện thao tác này.')
    if(input.action==='details'){
      if(!active)throw problem(409,'Cuộc hẹn không thể cập nhật.')
      if((input.meetingUrl&&row.type!==formats[1])||(input.location&&row.type!==formats[0]))throw problem(400,'Thông tin không phù hợp với hình thức trao đổi.')
      await q('UPDATE appointments SET location=$2,meeting_url=$3 WHERE id=$1',[id,input.location??row.location,input.meetingUrl===undefined?row.meeting_url:input.meetingUrl])
      await log('details_updated')
      return record('Thông tin tham gia cuộc hẹn đã cập nhật',randomUUID())
    }
    const next=teacherMoves[input.action]
    if(!next.from.includes(row.status)||(input.action==='reject'?!active:+new Date(row.starts_at)>+now))throw problem(409,'Cuộc hẹn chưa thể chuyển sang trạng thái này.')
    await q('UPDATE appointments SET status=$2 WHERE id=$1',[id,next.to])
    await q("UPDATE appointment_proposals SET state='closed' WHERE appointment_id=$1 AND state='pending'",[id])
    await q("UPDATE appointment_reminders SET result='closed',finished_at=$2 WHERE appointment_id=$1 AND finished_at IS NULL",[id,now])
    await log(next.to,input.action==='reject'?input.message:null)
    return record(next.title,next.to)
  })
  if(event){
    publishEvent(event)
    void sendWebPushToUser(db,process.env,teacher?event.userId:event.teacherId,{title:'ECHORICAL',body:'Bạn có cập nhật về một cuộc hẹn.',url:(teacher?'/appointments/':'/teacher/appointments/')+id,tag:'meeting-update:'+id},{now}).catch(()=>{})
  }
}

export function registerGardenMeetings(app,{db,clock,guestFor,guestActor,requireActor,validate,guestSchool,appointmentsEnabled,availableSlots,appointmentFields}) {
  const publicSchool=async r=>(await guestActor(db,r,clock()))?.school??guestSchool
  app.get('/api/v1/guest/meetings/config',async r=>{
    const {rows}=await db.query("SELECT t.id,t.display_name AS name,c.configuration FROM accounts t LEFT JOIN appointment_settings c ON c.teacher_id=t.id WHERE t.school=$1 AND t.role='teacher' AND t.active ORDER BY t.display_name",[await publicSchool(r)])
    return {enabled:appointmentsEnabled,teachers:rows.filter(t=>t.configuration?.enabled??true).map(t=>({id:t.id,name:t.name,
      formats:t.configuration?formats.filter((_,i)=>i===0?t.configuration.inPerson:t.configuration.online):formats,
      duration:t.configuration?.duration??null,window:t.configuration?.window??30,location:t.configuration?.location??''}))}
  })
  app.get('/api/v1/guest/meetings/availability',async r=>{
    const query=validate(dates,r.query), now=clock(),school=await publicSchool(r)
    if(!appointmentsEnabled)return {slots:[],days:{}}
    const slots=await availableSlots(db,school,now,query)
    const teacher=query.teacherId&&one(await db.query("SELECT id FROM accounts WHERE id=$1 AND school=$2 AND role='teacher' AND active",[query.teacherId,school]))
    const config=teacher&&await calendarSettings(db.query,teacher.id)
    const available=new Set(slots.map(slot=>localDate(slot.startsAt)))
    const working=new Set(config?schedulePreview(config,now,midnight(query.from),midnight(query.to)).map(([start])=>localDate(start)):[])
    const states={}
    for(let day=+midnight(query.from);day<+midnight(query.to);day+=dayMs){
      const date=localDate(day)
      states[date]=available.has(date)?'open':working.has(date)?'full':config&&date>=localDate(now)&&day<+midnight(localDate(now))+config.window*dayMs?'closed':'unavailable'
    }
    return {slots,days:states}
  })
  app.get('/api/v1/guest/meetings/me',async r=>{
    const person=await guestActor(db,r,clock())
    if(!person)return {items:[],more:false}
    const {filter,page}=validate(z.object({filter:z.enum(['upcoming','pending','proposal','completed','closed']).default('upcoming'),page:z.coerce.number().int().min(1).max(10000).default(1)}),r.query)
    const clauses={upcoming:"s.starts_at>$2 AND (a.status IN ('confirmed','in_progress') OR (a.status='pending' AND a.hold_until>$2))",
      pending:"a.status='pending' AND a.hold_until>$2",proposal:"p.id IS NOT NULL AND s.starts_at>$2 AND (a.status='confirmed' OR (a.status='pending' AND a.hold_until>$2))",
      completed:"a.status='completed' AND a.created_at<=$2",closed:"a.status IN ('rejected','canceled','no_show') OR (a.status='pending' AND a.hold_until<=$2) OR (a.status='confirmed' AND s.starts_at<=$2)"}
    const now=clock()
    const {rows}=await db.query(`SELECT ${appointmentFields},t.display_name AS teacher,(p.id IS NOT NULL) AS "hasProposal"
      FROM appointments a JOIN slots s ON s.id=a.slot_id JOIN accounts t ON t.id=s.teacher_id
      LEFT JOIN appointment_proposals p ON p.appointment_id=a.id AND p.state='pending'
      WHERE a.owner_id=$1 AND (${clauses[filter]}) ORDER BY s.starts_at ${['closed','completed'].includes(filter)?'DESC':'ASC'},a.id LIMIT 21 OFFSET $3`,
      [person.id,now,(page-1)*20])
    return {items:rows.slice(0,20).map(row=>row.status==='pending'&&+new Date(row.holdUntil)<=+now?{...row,status:'canceled',endReason:'expired',hasProposal:false}:row),more:rows.length>20}
  })
  app.get('/api/v1/studio/meeting-options',async r=>{
    const teacher=await requireActor(r,'teacher'),query=validate(dates,r.query)
    return {slots:await availableSlots(db,teacher.school,clock(),{...query,teacherId:teacher.id})}
  })
  for(const [namespace,teacher] of [['guest',false],['studio',true]]) {
    const path='/api/v1/'+namespace+'/meetings'
    const actor=r=>teacher?requireActor(r,'teacher'):guestFor(r,true)
    app.get(path+'/:id',async r=>appointmentDetail(db,await actor(r),validate(uuid,r.params.id),teacher,clock(),appointmentFields))
    app.post(path+'/:id/actions',async (r,reply)=>{
      await applyAction(db,await actor(r),validate(uuid,r.params.id),teacher,validate(transition,r.body),clock())
      return reply.code(204).send()
    })
  }
  const settings='/api/v1/studio/meeting-settings'
  app.get(settings,async r=>({settings:await calendarSettings(db.query,(await requireActor(r,'teacher')).id)??defaults}))
  app.post(settings+'/preview',async r=>{
    await requireActor(r,'teacher')
    return {slots:schedulePreview(validate(settingsSchema,r.body),clock()).slice(0,40).map(([start,end])=>({startsAt:new Date(start),endsAt:new Date(end)}))}
  })
  app.put(settings,async r=>{
    const teacher=await requireActor(r,'teacher'),config=validate(settingsSchema,r.body),now=clock()
    return db.transaction(async q=>{
      await q('SELECT id FROM accounts WHERE id=$1 FOR UPDATE',[teacher.id])
      await q('INSERT INTO appointment_settings VALUES($1,$2) ON CONFLICT(teacher_id) DO UPDATE SET configuration=EXCLUDED.configuration',[teacher.id,JSON.stringify(config)])
      return materializeSchedule(q,teacher,config,now,true)
    })
  })
  app.get('/api/v1/studio/meeting-analytics',async r=>{
    const actor=await requireActor(r,'teacher'),{from,to}=validate(dates,r.query)
    const params=[actor.id,midnight(from),midnight(to)]
    const [totals,hours]=await Promise.all([
      db.query("SELECT a.status,COUNT(*)::integer AS count,SUM(EXTRACT(EPOCH FROM s.ends_at-s.starts_at)/60)::integer AS minutes FROM appointments a JOIN slots s ON s.id=a.slot_id WHERE s.teacher_id=$1 AND s.starts_at>=$2 AND s.starts_at<$3 GROUP BY a.status",params),
      db.query("SELECT TO_CHAR(s.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh','HH24:00') AS hour,COUNT(*)::integer AS count FROM appointments a JOIN slots s ON s.id=a.slot_id WHERE s.teacher_id=$1 AND s.starts_at>=$2 AND s.starts_at<$3 GROUP BY hour ORDER BY count DESC,hour LIMIT 3",params),
    ])
    return {rows:totals.rows,hours:hours.rows}
  })
  app.get('/api/v1/studio/meeting-summary',async r=>{
    const {id}=await requireActor(r,'teacher'),now=clock(),today=midnight(localDate(now))
    return one(await db.query(`SELECT COUNT(*) FILTER (WHERE a.status='pending' AND a.hold_until>$2)::integer AS pending,
      COUNT(*) FILTER (WHERE a.status IN ('confirmed','in_progress','completed') AND s.starts_at>=$3 AND s.starts_at<$4)::integer AS today,
      COUNT(*) FILTER (WHERE a.status='confirmed' AND s.starts_at>$2)::integer AS upcoming,
      COUNT(*) FILTER (WHERE a.status='completed')::integer AS completed FROM appointments a JOIN slots s ON s.id=a.slot_id WHERE s.teacher_id=$1`,
      [id,now,today,new Date(+today+dayMs)]))
  })
}
