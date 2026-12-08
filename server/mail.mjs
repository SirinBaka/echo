import { createHmac, randomUUID } from 'node:crypto'
import { simpleParser } from 'mailparser'
import { digest } from './accounts.mjs'
import { sendMessage } from './cases.mjs'

const titles = {new:'Có hồ sơ tâm sự mới',student:'Có lời nhắn mới từ học sinh',reply:'Hồi âm đã được ghi nhận',overdue:'Hồ sơ chờ hồi âm quá 24 giờ'}
const day = 86400000
const apiRoot='https://gmail.googleapis.com/gmail/v1/users/me'
const one = result => result.rows[0]

export function createGmail(env) {
  const {GMAIL_CLIENT_ID,GMAIL_CLIENT_SECRET,GMAIL_REFRESH_TOKEN,GMAIL_MAILBOX,GMAIL_INBOX_LABEL}=env
  const credentials=[GMAIL_CLIENT_ID,GMAIL_CLIENT_SECRET,GMAIL_REFRESH_TOKEN,GMAIL_MAILBOX]
  if (!credentials.some(Boolean)) return null
  if (!credentials.every(Boolean) || !/^[a-z0-9._-]+@[a-z0-9.-]+$/i.test(GMAIL_MAILBOX) || (env.GMAIL_REPLY_ENABLED==='1' && !GMAIL_INBOX_LABEL)) {
    throw new Error('Gmail requires OAuth credentials and a dedicated mailbox. Gmail Reply also requires an inbox label.')
  }
  let access
  let expires=0
  async function api(path, options={}) {
    if (Date.now()>=expires) {
      const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',
        body:new URLSearchParams({client_id:GMAIL_CLIENT_ID,client_secret:GMAIL_CLIENT_SECRET,refresh_token:GMAIL_REFRESH_TOKEN,grant_type:'refresh_token'}),
        signal:AbortSignal.timeout(12000)})
      if (!response.ok) throw new Error('gmail_oauth')
      const token=await response.json()
      access=token.access_token
      expires=Date.now()+Math.max(0,token.expires_in-90)*1000
    }
    const response=await fetch(apiRoot+path,{...options,signal:AbortSignal.timeout(12000),
      headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'}})
    if (response.status===401) expires=0
    if (!response.ok) throw new Error('gmail_http_'+response.status)
    return response.json()
  }
  return {
    mailbox:GMAIL_MAILBOX.toLowerCase(),
    async send({id,to,replyTo,title,body}) {
      const subject='=?UTF-8?B?'+Buffer.from(title).toString('base64')+'?='
      const lines=['From: '+GMAIL_MAILBOX,'To: '+to,'Subject: '+subject,'Message-ID: <'+id+'@'+GMAIL_MAILBOX.split('@')[1]+'>',
        'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64']
      if (replyTo) lines.push('Reply-To: '+replyTo)
      return api('/messages/send',{method:'POST',body:JSON.stringify({raw:Buffer.from(lines.join('\r\n')+'\r\n\r\n'+Buffer.from(body).toString('base64').match(/.{1,76}/g).join('\r\n')).toString('base64url')})})
    },
    async sent(id) {
      const query=new URLSearchParams({labelIds:'SENT',q:'rfc822msgid:'+id+'@'+GMAIL_MAILBOX.split('@')[1],maxResults:'1'})
      return Boolean((await api('/messages?'+query)).messages?.length)
    },
    async *received(since) {
      let page
      do {
        const query=new URLSearchParams({labelIds:GMAIL_INBOX_LABEL,q:'after:'+Math.floor(since/1000),maxResults:'100'})
        if (page) query.set('pageToken',page)
        const list=await api('/messages?'+query)
        for (const {id} of list.messages??[]) yield {id,raw:async()=>api('/messages/'+encodeURIComponent(id)+'?format=raw')}
        page=list.nextPageToken
      } while (page)
    }
  }
}

export async function deliverOne(db, mail, {origin,secret,replyEnabled=true,urgentEnabled=true,now=new Date()}) {
  const claim=randomUUID()
  const event=await db.transaction(async q=>one(await q(
    "WITH pick AS (SELECT id FROM mail_outbox WHERE sent_at IS NULL AND available_at<=$1 ORDER BY available_at FOR UPDATE SKIP LOCKED LIMIT 1) "+
    "UPDATE mail_outbox o SET available_at=$2,attempts=attempts+1,lease_id=$3,last_result='sending' FROM pick WHERE o.id=pick.id RETURNING o.*",
    [now,new Date(now.getTime()+120000),claim])))
  if (!event) return false
  const complete=result=>db.query('UPDATE mail_outbox SET sent_at=$3,last_result=$4 WHERE id=$1 AND lease_id=$2',[event.id,claim,new Date(),result])
  try {
    const row=one(await db.query('SELECT * FROM cases WHERE id=$1',[event.case_id]))
    const urgent=event.kind==='urgent'||event.kind==='urgent_reminder'
    if (urgent) {
      if (!urgentEnabled) {await complete('closed');return true}
      const {rows:[current]}=await db.query('SELECT status FROM urgent_support_requests WHERE case_id=$1',[row.id])
      if (!row.teacher_id || !current || ['closed','cancelled'].includes(current.status)
        || (event.kind==='urgent_reminder'&&!['submitted','awaiting_review'].includes(current.status))) {
        await complete('closed');return true
      }
      const {rows:[delivered]}=await db.query(`SELECT 1 FROM notifications WHERE deduplication_key=$1
        AND recipient_user_id=$2 AND push_delivery_state='sent'`,[event.event_key,row.teacher_id])
      if (delivered) {await complete('sent_push');return true}
    }
    if (event.kind==='overdue' && (row.waiting_cycle!==event.cycle || event.reminder_hour<Math.min(72,Math.floor((now-Date.parse(row.waiting_since))/day)*24))) { await complete('closed'); return true }
    const teacher=one(await db.query(
      "SELECT * FROM accounts WHERE school=$1 AND role='teacher' AND office_email IS NOT NULL AND active AND ($2::uuid IS NULL OR id=$2) AND ($3::boolean=false OR id=(SELECT duty_teacher FROM schools WHERE id=$1)) ORDER BY (id=(SELECT duty_teacher FROM schools WHERE id=$1)) DESC NULLS LAST,id LIMIT 1",
      [row.school,row.teacher_id,event.kind==='overdue' && !row.teacher_id]))
    if (!teacher && urgent) {await complete('unavailable');return true}
    if (!teacher) throw new Error('no_office_mailbox')
    let replyTo
    if (replyEnabled && event.kind!=='reply' && !urgent) {
      const token=createHmac('sha256',secret).update(event.id+':'+teacher.id).digest('hex').slice(0,36)
      await db.query("INSERT INTO mail_reply_keys(token_hash,delivery_id,case_id,teacher_id,expires_at) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
        [digest(token),event.id,row.id,teacher.id,new Date(now.getTime()+14*day)])
      const [local,domain]=mail.mailbox.split('@')
      replyTo=local+'+'+token+'@'+domain
    }
    if (event.attempts>1 && mail.sent && await mail.sent(event.id)) { await complete('sent'); return true }
    if (urgent) {
      const {rows:[current]}=await db.query('SELECT status FROM urgent_support_requests WHERE case_id=$1',[row.id])
      if (!current || ['closed','cancelled'].includes(current.status) || (event.kind==='urgent_reminder'&&!['submitted','awaiting_review'].includes(current.status))) {
        await complete('closed');return true
      }
      await mail.send({id:event.id,to:teacher.office_email,title:'ECHORICAL · Có yêu cầu cần ưu tiên xem xét',
        body:'Vui lòng đăng nhập ECHORICAL Studio để xem hàng đợi hỗ trợ.\n\n'+origin+'/teacher/support-queue'})
      await complete('sent');return true
    }
    const label=event.kind==='overdue' && event.reminder_hour>24?'Hồ sơ chờ hồi âm quá '+event.reminder_hour+' giờ':titles[event.kind]
    if (event.kind==='overdue' && one(await db.query('SELECT waiting_cycle FROM cases WHERE id=$1',[row.id]))?.waiting_cycle!==event.cycle) {
      await complete('closed');return true
    }
    await mail.send({id:event.id,to:teacher.office_email,replyTo,title:'ECHORICAL · '+label+' · '+row.code,
      body:label+' ('+row.code+').\n\nMở trong Studio: '+origin+'/teacher/cases/'+encodeURIComponent(row.code)+
        (replyTo?'\n\nBạn cũng có thể bấm Reply và nhập hồi âm mới bằng văn bản.':'')})
    await complete('sent')
  } catch {
    await db.query('UPDATE mail_outbox SET available_at=$3,last_result=$4 WHERE id=$1 AND lease_id=$2',
      [event.id,claim,new Date(now.getTime()+Math.min(3600000,30000*2**Math.min(8,event.attempts))), 'retry'])
  }
  return true
}

export function newText(text) {
  const stripped=(text??'').replace(/\r\n/g,'\n')
    .split(/(?:^|\n)(?:On [\s\S]{0,600}? wrote:|Vào [\s\S]{0,600}? đã viết:|Vào [\s\S]{0,600}? viết:|>.*|--[ \t]*\n|-----Original Message-----|---------- Forwarded message ---------)/i)[0].trim()
  if (!stripped || stripped.length>1500 || /(?:^|\n)(?:From|Sent|Subject|Từ|Đã gửi|Chủ đề):|(?:<https?:\/\/|\[cid:)/i.test(stripped)) return null
  return stripped
}
function passesSender(parsed, from) {
  // Only use the first Authentication-Results field, added at the receiving Gmail boundary.
  const auth=parsed.headerLines.find(entry=>entry.key==='authentication-results')?.line.replace(/\r?\n[ \t]+/g,' ')
  if (!auth || !/^Authentication-Results:\s*mx\.google\.com\s*;/i.test(auth)) return false
  const dmarc=auth.split(';').find(part=>/^\s*dmarc=pass\b/i.test(part))
  const domain=dmarc && /\bheader\.from=([a-z0-9.-]+)\b/i.exec(dmarc)?.[1]?.toLowerCase()
  return Boolean(domain && domain===from.split('@')[1])
}
export async function ingest(db, mail, delivery, now=new Date()) {
  if (one(await db.query('SELECT result FROM mail_receipts WHERE provider_id=$1',[delivery.id]))) return 'duplicate'
  const raw=await delivery.raw()
  if (!raw.raw || raw.raw.length>2000000 || raw.labelIds?.some(l=>['SPAM','TRASH','SENT'].includes(l))) return 'skipped'
  const parsed=await simpleParser(Buffer.from(raw.raw,'base64url'),{skipHtmlToText:true,skipTextToHtml:true,skipImageLinks:true})
  const from=parsed.from?.value.length===1?parsed.from.value[0].address?.toLowerCase():''
  const recipients=(Array.isArray(parsed.to)?parsed.to:[parsed.to]).flatMap(group=>group?.value??[])
  const [local,domain]=mail.mailbox.split('@')
  const candidates=recipients.map(r=>r.address?.toLowerCase().split('@')).filter(p=>p?.[1]===domain && p[0].startsWith(local+'+'))
  const token=candidates.length===1?candidates[0][0].slice(local.length+1):''
  const replyHeader=parsed.inReplyTo
  const body=newText(parsed.text)
  const isAuto=parsed.headers.has('auto-submitted') && String(parsed.headers.get('auto-submitted')).toLowerCase()!=='no'
  const forwarded=/^(?:fwd?|chuyển tiếp):/i.test(parsed.subject??'')
  return db.transaction(async q=>{
    const saved=await q("INSERT INTO mail_receipts(provider_id,received_at,result) VALUES ($1,$2,'ignored') ON CONFLICT DO NOTHING",[delivery.id,now])
    if (!(saved.rowCount??saved.affectedRows)) return 'duplicate'
    if (!/^[a-f0-9]{36}$/.test(token) || !from || from===mail.mailbox || isAuto || forwarded || parsed.headers.has('list-id') ||
      !passesSender(parsed,from) || !replyHeader || !body) return 'ignored'
    const k=one(await q(`SELECT k.*,a.office_email,a.active,a.role,a.school,a.display_name,c.code,o.created_at
      FROM mail_reply_keys k JOIN accounts a ON a.id=k.teacher_id JOIN cases c ON c.id=k.case_id
      JOIN mail_outbox o ON o.id=k.delivery_id WHERE k.token_hash=$1 AND k.expires_at>$2`,[digest(token),now]))
    if (!k || !k.active || k.role!=='teacher' || k.office_email!==from || replyHeader!=='<'+k.delivery_id+'@'+domain+'>') return 'ignored'
    const row=one(await q('SELECT * FROM cases WHERE id=$1 FOR UPDATE',[k.case_id]))
    if (row.school!==k.school || (row.teacher_id && row.teacher_id!==k.teacher_id) ||
        (row.waiting_since && +new Date(row.waiting_since)>+new Date(k.created_at))) return 'ignored'
    if (!row.teacher_id) {
      await q("UPDATE cases SET teacher_id=$2,status='accepted' WHERE id=$1",[row.id,k.teacher_id])
      await q("INSERT INTO case_history(case_id,status,actor_id,created_at) VALUES ($1,'accepted',$2,$3)",[row.id,k.teacher_id,now])
      await q("INSERT INTO audit(case_id,actor_id,action,created_at) VALUES ($1,$2,'accept:gmail',$3)",[row.id,k.teacher_id,now])
    }
    await sendMessage(q,{...k,id:k.teacher_id},k.code,{content:body,key:'gmail:'+delivery.id,source:'gmail'},now)
    await q("UPDATE mail_receipts SET result='imported' WHERE provider_id=$1",[delivery.id])
    return 'imported'
  })
}

