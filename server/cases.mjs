import { randomUUID } from 'node:crypto'
import { jars } from '../src/data/jars.ts'
import { createNotification, notifySchoolTeachers, publishEvent } from './notifications.mjs'
import { problem } from './http-error.mjs'
import { caseDisclosure, storeDisclosure } from './echo-identity.mjs'
export { problem } from './http-error.mjs'

export const statuses = ['pending','accepted','supporting','responded','directMeetingRequired']
const privacyLabels = {1:'Ẩn danh',2:'Chia sẻ thông tin lớp',3:'Chủ động chia sẻ danh tính'}
export const allowedTransitions = {
  pending: ['accepted'],
  accepted: ['supporting','responded','directMeetingRequired'],
  supporting: ['responded','directMeetingRequired'],
  responded: ['supporting','directMeetingRequired'],
  directMeetingRequired: ['supporting','responded'],
}
export const waitMs = 24 * 3600000

export function fieldsFor(jarId, values) {
  const jar = jars.find(entry => entry.id === jarId && entry.questions.length)
  if (!jar) throw problem(400,'Biểu mẫu không hợp lệ.')
  const answers = []
  for (const q of jar.questions) {
    if (q.showWhen && values[q.showWhen.key] !== q.showWhen.value) continue
    const text = values[q.key]?.trim() ?? ''
    if ((q.required && !text) || text.length > (q.max ?? 240) ||
        (q.options && text && !q.options.includes(text)) || (q.kind === 'checkbox' && !['true','false'].includes(text))) {
      throw problem(400,'Vui lòng kiểm tra các mục trong biểu mẫu.')
    }
    if (text) answers.push({label:q.label,text:q.kind==='checkbox'?(text==='true'?'Có':'Không'):text})
  }
  return {
    answers, topic: jar.id==='view' ? values.topic.trim() : jar.name,
    anonymity: jar.id==='talk' ? (values.anonymous==='true'?'Ẩn danh':'Không chọn ẩn danh') : 'Không áp dụng',
    supportNeed: (jar.id==='talk'?values.wish:jar.id==='support'?values.person:undefined) || jar.summary,
  }
}

export async function enqueue(query, row, kind, key, now, cycle = null, reminder = null) {
  await query(`INSERT INTO mail_outbox (id,case_id,event_key,kind,cycle,created_at,available_at,reminder_hour)
    VALUES ($1,$2,$3,$4,$5,$6,$6,$7) ON CONFLICT DO NOTHING`,[randomUUID(),row.id,key,kind,cycle,now,reminder])
}
const history = (query,row,status,actor,now) => query('INSERT INTO case_history(case_id,status,actor_id,created_at) VALUES ($1,$2,$3,$4)',[row.id,status,actor.id,now])
const audit = (query,row,action,actor,now) => query('INSERT INTO audit(case_id,action,actor_id,created_at) VALUES ($1,$2,$3,$4)',[row.id,action,actor.id,now])

export async function createCase(db, actor, jar, values, requestKey, now, {privacy,offline=false,journey=false,urgent,background=false}={}) {
  if (actor.role !== 'student') throw problem(403,'Chỉ tài khoản học sinh có thể gửi tâm sự.')
  const f = urgent ? {
    topic:'Yêu cầu hỗ trợ gấp',anonymity:'Ẩn danh',supportNeed:'Tiếp nhận yêu cầu hỗ trợ gấp',
    answers:values.message?[{label:'Lời nhắn tùy chọn',text:values.message}]:[],
  } : fieldsFor(jar,privacy?{...values,contact:''}:values)
  const waiting = !urgent && f.anonymity==='Ẩn danh'
  return db.transaction(async q => {
    await q('SELECT id FROM accounts WHERE id=$1 FOR UPDATE',[actor.id])
    const {rows:[previous]}=await q('SELECT code,jar_id FROM cases WHERE owner_id=$1 AND request_key=$2',[actor.id,requestKey])
    if (previous) {
      if ((previous.jar_id==='urgent')!==Boolean(urgent)) throw problem(409,'Yêu cầu này đã được dùng cho một luồng khác.')
      return {code:previous.code,created:false}
    }
    const {rows:[n]} = await q("SELECT nextval('case_number') AS n")
    const code = 'LTV-' + String(n.n).padStart(3,'0')
    const {rows:[row]}=await q(`INSERT INTO cases(id,code,owner_id,school,jar_id,topic,anonymity,support_need,answers,created_at,updated_at,waiting_since,waiting_cycle,request_key)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10,$11,$12,$13) RETURNING *`,
      [randomUUID(),code,actor.id,actor.school,jar,f.topic,f.anonymity,f.supportNeed,JSON.stringify(f.answers),now,waiting?now:null,waiting?randomUUID():null,requestKey])
    if (privacy) await storeDisclosure(q,row.id,privacy,now)
    if (journey) await q(`INSERT INTO journey_case_links(case_id,journey_id,consent_source,created_at)
      SELECT $1,id,'future_cases',$3 FROM student_journeys WHERE owner_id=$2 AND active ON CONFLICT DO NOTHING`,[row.id,actor.id,now])
    await history(q,row,'pending',actor,now)
    if (urgent) {
      await q('UPDATE cases SET queue=$2,teacher_id=$3 WHERE id=$1',[row.id,'consultation',urgent.teacherId])
      await q(`INSERT INTO urgent_support_requests(case_id,status,next_reminder_at,updated_at)
        VALUES ($1,'submitted',$2,$3)`,[row.id,urgent.remindAt,now])
      await enqueue(q,row,'urgent','urgent:'+row.id,now)
      await createNotification(q,{recipientId:urgent.teacherId,role:'teacher',type:'URGENT_SUPPORT_RECEIVED',
        caseCode:code,title:'Có yêu cầu cần ưu tiên xem xét',resourceType:'urgent_support',resourceId:row.id,
        dedupKey:'urgent:'+row.id,now,background:urgent.background})
      return {code,created:true}
    }
    const queue=jar==='view'?'feedback':jar==='light'?'positive':jar==='support'?'connection':'consultation'
    const {rows:[updated]}=await q(`UPDATE cases SET queue=$2,teacher_id=(SELECT r.teacher_id FROM queue_routes r JOIN accounts a ON a.id=r.teacher_id AND a.active AND a.role='teacher' AND a.school=r.school WHERE r.school=cases.school AND r.queue=$2) WHERE id=$1 RETURNING teacher_id`,[row.id,queue])
    if (jar==='light' && values.public==='true') await q('INSERT INTO moderation_items(case_id,updated_at,submission_text) VALUES ($1,$2,$3)',[row.id,now,values.message.trim()])
    if (queue==='consultation' || queue==='connection') {
      await enqueue(q,row,'new','new:'+row.id,now)
      await notifySchoolTeachers(q, actor.school, updated?.teacher_id ?? null, {
        type: offline?'NEW_OFFLINE_MESSAGE':'NEW_CASE_ASSIGNED',
        caseCode: code,
        title: `Có hồ sơ mới cần tiếp nhận (${code})`,
        dedupKey: `new-case:${row.id}`,
        background,
        now,
      })
    }
    publishEvent({ kind: 'case', school: actor.school, teacherId: updated?.teacher_id ?? null, caseCode: code })
    return {code,created:true}
  })
}
function permits(row, actor) {
  return row && ((actor.role==='student' && row.owner_id===actor.id) ||
    (actor.role==='teacher' && row.school===actor.school && (!row.teacher_id || row.teacher_id===actor.id)))
}
async function accessible(query, code, actor, lock=false) {
  const {rows:[row]}=await query('SELECT * FROM cases WHERE code=$1'+(lock?' FOR UPDATE':''),[code])
  if (!permits(row,actor)) throw problem(404,'Không tìm thấy hồ sơ.')
  return row
}
function metadata(row, actor) {
  const joined = actor.role==='student' || row.teacher_id===actor.id
  return {
    id:row.code,jarId:row.jar_id,queue:row.queue,topic:row.topic,anonymity:privacyLabels[row.privacy_level]??row.anonymity,supportNeed:row.support_need,
    status:row.status,createdAt:row.created_at,updatedAt:row.updated_at,lastMessageAt:row.last_message_at ?? null,
    waitingSince:actor.role==='teacher'?row.waiting_since:null,unreadCount:Number(row.unread_count ?? 0),
    letterHasReply:Boolean(row.has_reply),unread:Number(row.unread_count ?? 0)>0,hasMessages:Boolean(row.last_message_at),
    pinned:actor.role==='teacher'?Boolean(row.pinned):false,
    postMood:row.post_mood?{mood:row.post_mood,note:row.post_mood_note??'',recordedAt:row.post_mood_at}:null,
    canRead:joined,answers:[],messages:[],history:[],note:'',
  }
}
const metrics = (actor) => `(SELECT MAX(m.created_at) FROM messages m WHERE m.case_id=c.id) AS last_message_at,
 (SELECT COUNT(*) FROM messages m WHERE m.case_id=c.id AND m.sender_role='${actor.role==='teacher'?'student':'teacher'}' AND m.read_at IS NULL) AS unread_count,
 EXISTS(SELECT 1 FROM messages m WHERE m.case_id=c.id AND m.sender_role='teacher') AS has_reply` +
 (actor.role==='teacher' ? ', EXISTS(SELECT 1 FROM teacher_pins p WHERE p.case_id=c.id AND p.teacher_id=$2) AS pinned' : '')
export async function listCases(db,actor,{limit,offset=0}={},now=new Date()) {
  if (!['student','teacher'].includes(actor.role)) return []
  const sql = actor.role==='student' ? 'c.owner_id=$1' : 'c.school=$1 AND (c.teacher_id=$2 OR c.teacher_id IS NULL)'
  const params=actor.role==='student'?[actor.id]:[actor.school,actor.id]
  const priority=actor.role==='teacher'?'CASE WHEN c.waiting_since<=$'+params.push(new Date(+now-waitMs))+' THEN c.waiting_since END ASC NULLS LAST, ':''
  const pagination=limit ? ' LIMIT $'+(params.push(limit))+' OFFSET $'+(params.push(offset)) : ''
  const {rows}=await db.query('SELECT c.code,c.jar_id,c.queue,c.teacher_id,c.topic,c.anonymity,c.support_need,c.status,c.created_at,c.updated_at,c.waiting_since,c.post_mood,c.post_mood_note,c.post_mood_at, p.level AS privacy_level, '+metrics(actor)+' FROM cases c LEFT JOIN case_privacy p ON p.case_id=c.id WHERE '+sql+' ORDER BY '+priority+'c.updated_at DESC, c.code DESC'+pagination,params)
  return rows.map(row=>metadata(row,actor))
}
export async function caseDetail(db,actor,code) {
  const row=await accessible(db.query,code,actor)
  const dto=metadata(row,actor)
  if (!dto.canRead) return dto
  const {rows}=await db.query(`SELECT m.*,r.answers AS card_answers,r.created_at AS card_answered_at
    FROM messages m LEFT JOIN support_card_responses r ON r.message_id=m.id WHERE m.case_id=$1 ORDER BY m.position`,[row.id])
  const {rows:events}=await db.query('SELECT status,created_at FROM case_history WHERE case_id=$1 ORDER BY id',[row.id])
  const targetRole=actor.role==='teacher'?'student':'teacher'
  const unread=rows.filter(m=>m.sender_role===targetRole&&!m.read_at).length
  const pinnedRow=actor.role==='teacher'?(await db.query('SELECT 1 FROM teacher_pins WHERE case_id=$1 AND teacher_id=$2',[row.id,actor.id])).rows[0]:null
  const privacy=await caseDisclosure(db,row.id)
  const answers=privacy ? row.answers.filter(answer=>![
    'Gửi ẩn danh', 'Thông tin liên hệ (tùy chọn)', 'Cách liên hệ (tùy chọn trong bản mẫu)',
  ].includes(answer.label)) : row.answers
  return {...dto,anonymity:privacyLabels[privacy?.level]??dto.anonymity,pinned:Boolean(pinnedRow),answers,privacy,history:events.map(e=>({status:e.status,date:e.created_at})),
    note:actor.role==='teacher'?row.note:'',unread:unread>0,unreadCount:unread,
    messages:rows.map(m=>({id:m.id,caseId:row.code,content:m.content,createdAt:m.created_at,readAt:m.read_at,
      senderRole:m.sender_role,senderName:m.sender_role==='teacher'?m.sender_name:undefined,source:m.source,isMock:false,
      supportCard:m.support_card??undefined,
      cardResponse:m.card_answered_at ? {answers:m.card_answers,createdAt:m.card_answered_at} : undefined}))}
}

export async function updateCase(db,actor,code,{status,note},now) {
  if (actor.role!=='teacher') throw problem(403,'Chỉ giáo viên có thể cập nhật hồ sơ.')
  await db.transaction(async q=>{
    const row=await accessible(q,code,actor,true)
    if (!row.teacher_id && (status!=='accepted' || note!==undefined)) throw problem(409,'Hãy tiếp nhận hồ sơ trước.')
    if (status && status!==row.status && !allowedTransitions[row.status]?.includes(status)) {
      throw problem(409,'Không thể chuyển sang trạng thái này từ trạng thái hiện tại.')
    }
    const next=status??row.status
    await q('UPDATE cases SET teacher_id=$2,status=$3,note=$4,updated_at=$5 WHERE id=$1',
      [row.id,actor.id,next,note??row.note,now])
    if (next!==row.status) {
      await history(q,row,next,actor,now)
      await createNotification(q, {
        recipientId: row.owner_id,
        role: 'student',
        type: next==='accepted'?'CASE_ACCEPTED':'CASE_STATUS_CHANGED',
        caseCode: code,
        title: next==='accepted' ? `Hồ sơ ${code} đã được tiếp nhận` : `Hồ sơ ${code} vừa cập nhật trạng thái`,
        dedupKey: `status:${row.id}:${next}:${now.getTime()}`,
        now,
      })
      publishEvent({ kind: 'case', userId: row.owner_id, school: row.school, teacherId: actor.id, caseCode: code })
    }
    await audit(q,row,note!==undefined?'note':'status',actor,now)
  })
}
export async function recordPostMood(db,actor,code,{mood,note=''},now) {
  if (actor.role!=='student') throw problem(403,'Chỉ học sinh mới có thể ghi nhận cảm xúc sau tư vấn.')
  return db.transaction(async q=>{
    const row=await accessible(q,code,actor,true)
    const {rows:[replied]}=await q("SELECT 1 AS ok FROM messages WHERE case_id=$1 AND sender_role='teacher' LIMIT 1",[row.id])
    if (row.status!=='responded' && !replied) throw problem(409,'Thư chưa có hồi âm từ giáo viên.')
    await q('UPDATE cases SET post_mood=$2,post_mood_note=$3,post_mood_at=$4,updated_at=$4 WHERE id=$1',[row.id,mood,note,now])
    publishEvent({ kind: 'case', userId: row.owner_id, school: row.school, teacherId: row.teacher_id ?? null, caseCode: code })
    return {mood,note,recordedAt:now.toISOString()}
  })
}
export async function sendMessage(query, actor, code, {content,status,key,source,supportCard=null,offline=false,background=false},now) {
  const row=await accessible(query,code,actor,true)
  const teacher=actor.role==='teacher'
  if (teacher && row.teacher_id!==actor.id) throw problem(409,'Hãy tiếp nhận hồ sơ trước khi gửi.')
  if (!teacher && status) throw problem(403,'Học sinh không thể đổi trạng thái hồ sơ.')
  if (status && status!==row.status && !allowedTransitions[row.status]?.includes(status)) {
    throw problem(409,'Không thể chuyển sang trạng thái này từ trạng thái hiện tại.')
  }
  const id=randomUUID()
  const {rowCount,affectedRows}=await query(`INSERT INTO messages(id,case_id,sender_id,sender_role,sender_name,content,source,created_at,request_key,support_card)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(case_id,sender_id,request_key) DO NOTHING`,
    [id,row.id,actor.id,actor.role,teacher?actor.display_name:'',content,source,now,key,supportCard])
  if (!(rowCount??affectedRows)) return
  const newCycle=!teacher && row.anonymity==='Ẩn danh' && !row.waiting_cycle
  await query('UPDATE cases SET updated_at=$2,status=$3,waiting_cycle=$4,waiting_since=$5 WHERE id=$1',
    [row.id,now,status??row.status,teacher?null:newCycle?randomUUID():row.waiting_cycle,teacher?null:newCycle?now:row.waiting_since])
  if (status && status!==row.status) await history(query,row,status,actor,now)
  await enqueue(query,row,teacher?'reply':'student','message:'+id,now)
  if (teacher) {
    await createNotification(query, {
      recipientId: row.owner_id,
      role: 'student',
        type: supportCard?'SUPPORT_CARD_RECEIVED':'TEACHER_REPLY_RECEIVED',
      caseCode: code,
        resourceType: supportCard?'support_card':'message',
        resourceId: id,
      title: `Có lời hồi âm mới cho hồ sơ ${code}`,
      dedupKey: `msg:${id}`,
        background,
      now,
    })
    publishEvent({ kind: 'message', userId: row.owner_id, school: row.school, teacherId: actor.id, caseCode: code })
  } else {
    await notifySchoolTeachers(query, row.school, row.teacher_id, {
      type: offline?'NEW_OFFLINE_MESSAGE':'STUDENT_REPLY_RECEIVED',
      caseCode: code,
      resourceType:'message',
      resourceId:id,
      title: `Học sinh vừa gửi lời nhắn mới (${code})`,
      dedupKey: `msg:${id}`,
      background,
      now,
    })
    publishEvent({ kind: 'message', school: row.school, teacherId: row.teacher_id, caseCode: code })
  }
  await audit(query,row,'send:'+source,actor,now)
  return id
}
export async function readThrough(db, actor, code, messageId,now) {
  if (!['student','teacher'].includes(actor.role)) throw problem(403,'Không có quyền đánh dấu đã đọc.')
  const targetRole=actor.role==='teacher'?'student':'teacher'
  return db.transaction(async q=>{
    const row=await accessible(q,code,actor,true)
    if (actor.role==='teacher' && row.teacher_id!==actor.id) throw problem(409,'Hãy tiếp nhận hồ sơ trước.')
    const {rows:[message]}=await q('SELECT position FROM messages WHERE id=$1 AND case_id=$2 AND sender_role=$3',[messageId,row.id,targetRole])
    if (!message) throw problem(400,'Mốc hồi âm không hợp lệ.')
    await q('UPDATE messages SET read_at=$4 WHERE case_id=$1 AND position<=$2 AND sender_role=$3 AND read_at IS NULL',[row.id,message.position,targetRole,now])
    publishEvent({ kind: 'read', userId: actor.id, school: row.school, teacherId: row.teacher_id, caseCode: code })
  })
}

export async function pinCase(db, actor, code, pinned, now) {
  if (actor.role!=='teacher') throw problem(403,'Chỉ giáo viên có thể ghim hồ sơ.')
  const row=await accessible(db.query,code,actor)
  if (pinned) {
    await db.query('INSERT INTO teacher_pins(teacher_id,case_id,pinned_at) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',[actor.id,row.id,now])
  } else {
    await db.query('DELETE FROM teacher_pins WHERE teacher_id=$1 AND case_id=$2',[actor.id,row.id])
  }
}

export async function unreadSummary(db, actor) {
  if (!actor || !['student','teacher'].includes(actor.role)) {
    return { unreadMessages: 0, unreadConversations: 0, unreadNotifications: 0, pendingCases: 0 }
  }
  const {rows:[notif]} = await db.query('SELECT COUNT(*)::integer AS count FROM notifications WHERE recipient_user_id=$1 AND read_at IS NULL',[actor.id])
  if (actor.role==='student') {
    const {rows:[row]} = await db.query(`
      SELECT COUNT(*)::integer AS messages, COUNT(DISTINCT m.case_id)::integer AS conversations
      FROM messages m JOIN cases c ON c.id=m.case_id
      WHERE c.owner_id=$1 AND m.sender_role='teacher' AND m.read_at IS NULL`,[actor.id])
    return {
      unreadMessages: row?.messages ?? 0,
      unreadConversations: row?.conversations ?? 0,
      unreadNotifications: notif?.count ?? 0,
      pendingCases: 0,
    }
  }
  const {rows:[row]} = await db.query(`
    SELECT
      (SELECT COUNT(*)::integer FROM messages m JOIN cases c ON c.id=m.case_id
       WHERE c.school=$1 AND (c.teacher_id=$2 OR c.teacher_id IS NULL) AND m.sender_role='student' AND m.read_at IS NULL) +
      (SELECT COUNT(*)::integer FROM cases c
       WHERE c.school=$1 AND (c.teacher_id=$2 OR c.teacher_id IS NULL) AND c.status='pending'
         AND NOT EXISTS(SELECT 1 FROM messages m WHERE m.case_id=c.id AND m.sender_role='student')) AS messages,
      (SELECT COUNT(*)::integer FROM cases c
       WHERE c.school=$1 AND (c.teacher_id=$2 OR c.teacher_id IS NULL)
         AND (c.status='pending' OR EXISTS(SELECT 1 FROM messages m WHERE m.case_id=c.id AND m.sender_role='student' AND m.read_at IS NULL))) AS conversations,
      (SELECT COUNT(*)::integer FROM cases c
       WHERE c.school=$1 AND (c.teacher_id=$2 OR c.teacher_id IS NULL) AND c.status='pending') AS pending`,[actor.school,actor.id])
  return {
    unreadMessages: Number(row?.messages ?? 0),
    unreadConversations: Number(row?.conversations ?? 0),
    unreadNotifications: notif?.count ?? 0,
    pendingCases: Number(row?.pending ?? 0),
  }
}
export const overdue = async (db,now) => db.transaction(async q => {
  const {rows}=await q(`SELECT c.id,c.waiting_cycle, d.hour FROM cases c
    CROSS JOIN LATERAL (SELECT LEAST(3,FLOOR(EXTRACT(EPOCH FROM ($1::timestamptz-c.waiting_since))/86400))::integer*24 AS hour) d
    WHERE c.waiting_since <= $2 AND NOT EXISTS (SELECT 1 FROM mail_outbox m
      WHERE m.kind='overdue' AND m.cycle=c.waiting_cycle AND m.reminder_hour=d.hour)
    ORDER BY c.waiting_since LIMIT 100`,[now,new Date(now.getTime()-waitMs)])
  for (const row of rows) {
    await q("UPDATE mail_outbox SET last_result='closed',sent_at=$3 WHERE cycle=$1 AND kind='overdue' AND reminder_hour<$2 AND sent_at IS NULL AND (lease_id IS NULL OR available_at<=$3)",[row.waiting_cycle,row.hour,now])
    await enqueue(q,row,'overdue','overdue:'+row.waiting_cycle+':'+row.hour,now,row.waiting_cycle,row.hour)
  }
})

