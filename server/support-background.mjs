import { enqueue } from './cases.mjs'
import { createNotification } from './notifications.mjs'
import { pushPublicConfig, sendWebPushToUser } from './push.mjs'
import { echoFeatures } from './echo-features.mjs'
import { intervalMinutes } from './smart-queue.mjs'

const unacknowledged=['submitted','awaiting_review']
const relevant={
  NEW_CASE_ASSIGNED:'Bạn có một thư mới cần tiếp nhận.',
  NEW_OFFLINE_MESSAGE:'Bạn có một lời nhắn mới cần xem xét.',
  STUDENT_REPLY_RECEIVED:'Bạn có một lời nhắn mới từ học sinh.',
  TEACHER_REPLY_RECEIVED:'Bạn có một lời hồi âm mới.',
  SUPPORT_CARD_RECEIVED:'Bạn có một thẻ hỗ trợ mới.',
  URGENT_SUPPORT_RECEIVED:'Bạn có một yêu cầu cần ưu tiên xem xét.',
  URGENT_SUPPORT_REMINDER:'Có yêu cầu ưu tiên đang chờ tiếp nhận.',
  URGENT_SUPPORT_ACKNOWLEDGED:'Giáo viên đã tiếp nhận yêu cầu của bạn.',
  URGENT_SUPPORT_UPDATED:'Yêu cầu hỗ trợ có cập nhật.',
  SAFETY_REVIEW_REQUIRED:'Có một mục cần xem xét trong Studio.',
  SUPPORT_FOLLOWUP_DUE:'Có một hồ sơ đến mốc theo dõi.',
  SUPPORT_UNREAD_REMINDER:'Bạn có một lời hồi âm chưa đọc.',
}

export async function scheduleSupportReminders(db,env,now) {
  const features=echoFeatures(env)
  const wait=intervalMinutes(env.URGENT_REMINDER_MINUTES,30)*60000
  if (!features.smartQueue && !features.backgroundSupport) return
  await db.transaction(async q=>{
    if (features.urgentSupport) {
      const {rows}=await q(`SELECT c.id,c.code,c.teacher_id,u.reminder_count FROM urgent_support_requests u JOIN cases c ON c.id=u.case_id
        JOIN accounts a ON a.id=c.teacher_id AND a.active AND a.role='teacher' AND a.school=c.school
        WHERE u.status IN ('submitted','awaiting_review') AND u.next_reminder_at<=$1 ORDER BY u.next_reminder_at LIMIT 30 FOR UPDATE OF u SKIP LOCKED`,[now])
      for (const item of rows) {
        const step=item.reminder_count+1
        const key='urgent-reminder:'+item.id+':'+step
        await q('UPDATE urgent_support_requests SET reminder_count=$2,next_reminder_at=$3 WHERE case_id=$1',
          [item.id,step,step>=3?null:new Date(+now+wait)])
        await enqueue(q,item,'urgent_reminder',key,now)
        await createNotification(q,{recipientId:item.teacher_id,role:'teacher',type:'URGENT_SUPPORT_REMINDER',caseCode:item.code,
          resourceType:'urgent_support',resourceId:item.id,title:'Có yêu cầu ưu tiên chưa tiếp nhận',dedupKey:key,background:features.backgroundSupport,now})
      }
    }
    if (features.smartQueue) {
      const {rows}=await q(`SELECT c.id,c.code,c.teacher_id,s.follow_up_at FROM support_queue_controls s JOIN cases c ON c.id=s.case_id
        JOIN accounts a ON a.id=c.teacher_id AND a.active AND a.role='teacher' AND a.school=c.school
        WHERE s.follow_up_at<=$1 AND s.follow_up_sent_at IS NULL AND s.status NOT IN ('completed','cancelled')
        ORDER BY s.follow_up_at LIMIT 30 FOR UPDATE OF s SKIP LOCKED`,[now])
      for (const item of rows) {
        await q('UPDATE support_queue_controls SET follow_up_sent_at=$2 WHERE case_id=$1',[item.id,now])
        await createNotification(q,{recipientId:item.teacher_id,role:'teacher',type:'SUPPORT_FOLLOWUP_DUE',caseCode:item.code,
          resourceType:'case',resourceId:item.id,title:'Hồ sơ đã đến mốc theo dõi',
          dedupKey:'support-followup:'+item.id+':'+new Date(item.follow_up_at).toISOString(),background:features.backgroundSupport,now})
      }
    }
    if (features.backgroundSupport) {
      const cutoff=new Date(+now-intervalMinutes(env.SUPPORT_UNREAD_REMINDER_MINUTES,1440)*60000)
      const {rows}=await q(`SELECT DISTINCT ON (c.owner_id) c.owner_id,c.code,m.id FROM support_reminder_preferences p
        JOIN accounts a ON a.id=p.owner_id AND a.active JOIN cases c ON c.owner_id=p.owner_id JOIN messages m ON m.case_id=c.id
        WHERE p.enabled AND m.sender_role='teacher' AND m.read_at IS NULL AND m.created_at<=$1 AND m.created_at>=p.updated_at
        AND NOT EXISTS(SELECT 1 FROM notifications n WHERE n.deduplication_key='support-unread:'||m.id::text)
        AND NOT EXISTS(SELECT 1 FROM notifications n WHERE n.recipient_user_id=c.owner_id AND n.notification_type='SUPPORT_UNREAD_REMINDER'
          AND n.created_at>$2)
        ORDER BY c.owner_id,m.created_at DESC,m.id LIMIT 30`,[cutoff,new Date(+now-86400000)])
      for (const item of rows) {
        const {rows:[preference]}=await q('SELECT enabled,updated_at FROM support_reminder_preferences WHERE owner_id=$1 FOR UPDATE',[item.owner_id])
        if (!preference?.enabled) continue
        const {rows:[valid]}=await q(`SELECT 1 FROM messages m WHERE m.id=$1 AND m.read_at IS NULL AND m.created_at>=$2
          AND NOT EXISTS(SELECT 1 FROM notifications n WHERE n.recipient_user_id=$3 AND n.notification_type='SUPPORT_UNREAD_REMINDER' AND n.created_at>$4)`,
        [item.id,preference.updated_at,item.owner_id,new Date(+now-86400000)])
        if (!valid) continue
        await createNotification(q,{recipientId:item.owner_id,role:'student',type:'SUPPORT_UNREAD_REMINDER',caseCode:item.code,
          resourceType:'message',resourceId:item.id,title:'Bạn có một lời hồi âm chưa đọc',
          dedupKey:'support-unread:'+item.id,background:true,now})
      }
    }
  })
}

export async function deliverSupportPush(db,env,now,send=sendWebPushToUser) {
  const features=echoFeatures(env)
  if (!features.backgroundSupport) return false
  if (send===sendWebPushToUser && !pushPublicConfig(env).configured) return false
  const {rows:[job]}=await db.query(`WITH pick AS (
    SELECT id FROM notifications WHERE push_delivery_state='pending' ORDER BY created_at,id LIMIT 1 FOR UPDATE SKIP LOCKED
    ) UPDATE notifications n SET push_delivery_state='sending',push_attempted_at=$1 FROM pick WHERE n.id=pick.id RETURNING n.*`,[now])
  if (!job) return false
  try {
    const {rows:[item]}=await db.query(`SELECT c.owner_id,c.teacher_id,c.school,u.status AS urgent,
      a.active,a.role,a.school AS staff_school FROM cases c JOIN accounts a ON a.id=$2
      LEFT JOIN urgent_support_requests u ON u.case_id=c.id WHERE c.code=$1`,[job.related_case_code,job.recipient_user_id])
    const type=job.notification_type
    const teacher=job.recipient_role==='teacher'
    const urgent=type.startsWith('URGENT_SUPPORT_')
    const wasRead=type==='SUPPORT_UNREAD_REMINDER' && !(await db.query(`SELECT 1 FROM messages m JOIN support_reminder_preferences p ON p.owner_id=$2
      WHERE m.id=$1 AND m.read_at IS NULL AND p.enabled`,[job.related_resource_id,job.recipient_user_id])).rows.length
    const schoolQueue=['NEW_CASE_ASSIGNED','NEW_OFFLINE_MESSAGE','STUDENT_REPLY_RECEIVED'].includes(type)
    const recent=+now-new Date(job.created_at).getTime()<=86400000
    const allowed=Boolean(recent && item?.active && item.role===job.recipient_role && relevant[type] && !wasRead
      && (!urgent || features.urgentSupport)
      && (type!=='SAFETY_REVIEW_REQUIRED' || features.safetyCenter)
      && (type!=='SUPPORT_FOLLOWUP_DUE' || features.smartQueue)
      && (teacher ? (item.teacher_id===job.recipient_user_id || (schoolQueue&&!item.teacher_id)) && item.staff_school===item.school : item.owner_id===job.recipient_user_id)
      && (!urgent || item.urgent!=='cancelled' || type==='URGENT_SUPPORT_UPDATED')
      && (type!=='URGENT_SUPPORT_REMINDER'||unacknowledged.includes(item.urgent)))
    if (allowed) {
      const coordination=urgent||type==='SUPPORT_FOLLOWUP_DUE'
      const path=teacher ? coordination ? '/teacher/support-queue' : type==='SAFETY_REVIEW_REQUIRED' ? '/teacher/safety' : '/teacher/cases/'+job.related_case_code
        : urgent ? '/urgent-support' : '/inbox/'+job.related_case_code
      const result=await send(db,env,job.recipient_user_id,{title:teacher?'ECHORICAL Studio':'ECHORICAL',body:relevant[type],
        url:path,tag:'echo-support:'+job.id},{now})
      await db.query("UPDATE notifications SET push_delivery_state=$2 WHERE id=$1",[job.id,result.sent>0?'sent':'finished'])
    } else {
      await db.query("UPDATE notifications SET push_delivery_state='finished' WHERE id=$1",[job.id])
    }
  } catch {
    await db.query("UPDATE notifications SET push_delivery_state='finished' WHERE id=$1",[job.id])
  }
  return true
}
