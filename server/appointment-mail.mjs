import { randomUUID } from 'node:crypto'
import { createNotification } from './notifications.mjs'
import { sendWebPushToUser } from './push.mjs'

const stamp=new Intl.DateTimeFormat('vi-VN',{dateStyle:'full',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'})

export async function notifyAppointmentReminders(db,env,now) {
  const deliveries=await db.transaction(async q=>{
    const {rows}=await q(`SELECT a.id,a.owner_id,s.teacher_id,r.generation,m.minutes,
      'meeting-reminder:'||a.id||':'||r.generation||':'||m.minutes AS key
      FROM appointment_reminders r JOIN appointments a ON a.id=r.appointment_id JOIN slots s ON s.id=a.slot_id
      LEFT JOIN appointment_settings cfg ON cfg.teacher_id=s.teacher_id
      JOIN LATERAL (SELECT MIN(value::integer) AS minutes FROM jsonb_array_elements_text(COALESCE(cfg.configuration->'reminders','[1440]'::jsonb)) value
        WHERE s.starts_at-make_interval(mins=>value::integer)<=$1) m ON m.minutes IS NOT NULL
      WHERE a.status='confirmed' AND s.starts_at>$1 AND NOT EXISTS (SELECT 1 FROM notifications n
        WHERE n.deduplication_key='meeting-reminder:'||a.id||':'||r.generation||':'||m.minutes||':student')
      ORDER BY s.starts_at FOR UPDATE OF r SKIP LOCKED LIMIT 40`,[now])
    for(const row of rows)for(const [role,recipientId] of [['student',row.owner_id],['teacher',row.teacher_id]]) {
      await createNotification(q,{recipientId,role,type:'APPOINTMENT_REMINDER',appointmentId:row.id,
        title:'Sắp đến lịch trao đổi',dedupKey:row.key+':'+role,now})
    }
    return rows
  })
  for(const row of deliveries)for(const [userId,base] of [[row.owner_id,'/appointments/'],[row.teacher_id,'/teacher/appointments/']]) {
    await sendWebPushToUser(db,env,userId,{title:'ECHORICAL',body:'Sắp đến lịch trao đổi.',url:base+row.id,tag:row.key},{now}).catch(()=>{})
  }
}

export function deliverAppointmentReminder(db,mail,options) {
  return deliverAppointmentMail(db,mail,options,false)
}

export function deliverAppointmentRequest(db,mail,options) {
  return deliverAppointmentMail(db,mail,options,true)
}

async function deliverAppointmentMail(db, mail, {origin,now=new Date()},request) {
  const table=request?'appointment_request_mail':'appointment_reminders'
  const lease=randomUUID()
  const {rows:[job]}=await db.query(`WITH pick AS (
    SELECT appointment_id FROM ${table} WHERE finished_at IS NULL AND available_at<=$1
    ORDER BY available_at,appointment_id FOR UPDATE SKIP LOCKED LIMIT 1
  ) UPDATE ${table} r SET available_at=$2,lease_id=$3,attempts=attempts+1,result='sending'
    FROM pick WHERE r.appointment_id=pick.appointment_id RETURNING r.appointment_id,r.attempts${request?'':',r.generation'}`,
    [now,new Date(+now+120000),lease])
  if(!job) return false
  const id=job.appointment_id
  const messageId=(request?'appointment-request-':'appointment-')+id+(job.generation?'-'+job.generation:'')
  const finish=result=>db.query(`UPDATE ${table} SET result=$3,finished_at=$4 WHERE appointment_id=$1 AND lease_id=$2 AND finished_at IS NULL`,[id,lease,result,now])
  try {
    if(job.attempts>1 && await mail.sent(messageId)) {
      await finish('sent')
      return true
    }
    const {rows:[appointment]}=await db.query(`SELECT a.type,s.starts_at,s.ends_at,t.office_email,t.active
      FROM appointments a JOIN slots s ON s.id=a.slot_id JOIN accounts t ON t.id=s.teacher_id
      JOIN ${table} r ON r.appointment_id=a.id
      WHERE a.id=$1 AND r.lease_id=$2 AND r.finished_at IS NULL AND s.starts_at>$3
      AND ${request?"a.status='pending' AND a.hold_until>$3":"a.status='confirmed'"}`,[id,lease,now])
    if(!appointment) {
      await finish('closed')
      return true
    }
    if(!appointment.active||!appointment.office_email) throw new Error('no_office_mailbox')
    await mail.send({id:messageId,to:appointment.office_email,title:request?'ECHORICAL · Có yêu cầu đặt lịch mới':'ECHORICAL · Nhắc lịch tư vấn',
      body:request?`Có yêu cầu đặt lịch đang chờ xử lý.\n\nMở trong Studio: ${origin}/teacher/appointments/${id}`:
        `Bắt đầu: ${stamp.format(new Date(appointment.starts_at))}\nKết thúc: ${stamp.format(new Date(appointment.ends_at))}\nHình thức: ${appointment.type}\n\nMở trong Studio: ${origin}/teacher/appointments/${id}`})
    await finish('sent')
  } catch {
    const delay=Math.min(3600000,30000*2**Math.min(job.attempts,8))
    await db.query(`UPDATE ${table} SET available_at=$3,result='retry' WHERE appointment_id=$1 AND lease_id=$2 AND finished_at IS NULL`,
      [id,lease,new Date(+now+delay)])
  }
  return true
}
