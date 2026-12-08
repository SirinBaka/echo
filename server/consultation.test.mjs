import assert from 'node:assert/strict'
import test from 'node:test'
import { openDatabase } from './db.mjs'
import { provision } from './accounts.mjs'
import { buildApp } from './app.mjs'
import { overdue, waitMs } from './cases.mjs'
import { deliverOne, ingest, newText } from './mail.mjs'
import { randomUUID } from 'node:crypto'

const origin='http://localhost:5174'
const mailbox='echorical@example.com'
const password='Local-test-only-2026'
const values={message:'Nội dung hư cấu phục vụ kiểm thử.',wish:'Mong muốn được phản hồi',anonymous:'true',contact:'không được lưu'}
const secret='local-test-only-32-characters-or-more'

test('case access, idempotency, unread, two-way replies, 24h and Gmail import',async t=>{
  const db=await openDatabase()
  let time=Date.parse('2026-04-01T02:00:00Z')
  const clock=()=>new Date(time)
  const env={}
  const app=buildApp({db,origin,clock,env})
  t.after(async()=>{await app.close();await db.close()})
  for (const [name,role,school] of [['student','student','demo'],['other','student','demo'],['teacher','teacher','demo'],['rival','teacher','demo'],['outside','teacher','elsewhere']]) {
    await provision(db,{email:name+'@example.com',password,role,name,school,officeEmail:name==='teacher'?'teacher@school.example':undefined})
  }
  const request=(method,url,payload,cookie,requestOrigin=origin)=>app.inject({method,url:'/api/v1'+url,headers:{origin:requestOrigin,...(cookie?{cookie}:{})},payload})
  async function auth(name) {
    const response=await request('POST','/session',{email:name+'@example.com',password})
    assert.equal(response.statusCode,200,response.body)
    return response.headers['set-cookie'].split(';')[0]
  }
  let student=await auth('student')
  const other=await auth('other')
  let teacher=await auth('teacher')
  const rival=await auth('rival')
  const outside=await auth('outside')
  assert.equal((await request('GET','/cases')).statusCode,401)
  assert.equal((await request('POST','/cases',{jarId:'talk',values,key:randomUUID()},student,'https://elsewhere.example')).statusCode,403)
  const key=randomUUID()
  const created=await request('POST','/cases',{jarId:'talk',values,key},student)
  assert.equal(created.statusCode,201,created.body)
  const id=created.json().id
  assert.equal(id,'LTV-001')
  assert.equal((await request('POST','/cases',{jarId:'talk',values,key},student)).json().id,id)
  assert.equal((await request('GET','/cases/'+id,undefined,other)).statusCode,404)
  assert.equal((await request('GET','/cases/'+id,undefined,outside)).statusCode,404)
  const queued=(await request('GET','/cases/'+id,undefined,teacher)).json().item
  assert.equal(queued.canRead,false)
  assert.deepEqual(queued.answers,[])
  const accepted=await request('PATCH','/cases/'+id,{status:'accepted'},teacher)
  assert.equal(accepted.statusCode,204,accepted.body)
  assert.equal((await request('PATCH','/cases/'+id,{status:'accepted'},rival)).statusCode,404)
  const detail=(await request('GET','/cases/'+id,undefined,teacher)).json().item
  assert.equal(detail.canRead,true)
  assert.equal(detail.answers[0].text,values.message)
  assert.equal(detail.answers.some(answer=>answer.text===values.contact),false)
  assert.equal((await request('PATCH','/cases/'+id,{note:'Ghi chú nội bộ hư cấu'},teacher)).statusCode,204)
  assert.equal((await request('GET','/cases/'+id,undefined,student)).json().item.note,'')
  const sent=[]
  const mail={mailbox,send:async value=>{sent.push(value)}}
  async function deliver() {
    for(let n=0;n<20 && await deliverOne(db,mail,{origin,secret,now:clock()});n++) {}
  }
  await deliver()
  assert.equal(sent.length,1)
  assert.ok(sent[0].replyTo.startsWith('echorical+'))
  assert.equal(sent[0].to,'teacher@school.example')
  assert.ok(sent[0].body.includes(id))
  assert.ok(!sent[0].body.includes(values.message))
  const path='/cases/'+id+'/messages'
  time+=3600000
  const studentKey=randomUUID()
  const extra=await request('POST',path,{content:'Em gửi thêm.',key:studentKey},student)
  assert.equal(extra.statusCode,204,extra.body)
  assert.equal((await request('POST',path,{content:'Em gửi thêm.',key:studentKey},student)).statusCode,204)
  time+=waitMs-3600000-1
  await overdue(db,clock())
  assert.equal((await db.query("SELECT * FROM mail_outbox WHERE kind='overdue'")).rows.length,0)
  time++
  student=await auth('student')
  teacher=await auth('teacher')
  await Promise.all([overdue(db,clock()),overdue(db,clock())])
  assert.equal((await db.query("SELECT * FROM mail_outbox WHERE kind='overdue'")).rows.length,1)
  await deliver()
  assert.equal(sent.length,3)
  const overdueMail=sent.find(m=>m.title.includes('quá 24 giờ'))
  assert.ok(overdueMail)
  function gmail(id, content, settings={}) {
    const {from='teacher@school.example',event=overdueMail,pass=true,auto=false}=settings
    const raw=['Authentication-Results: mx.google.com; dmarc='+(pass?'pass':'fail')+' header.from='+from.split('@')[1],
      'From: '+from,'To: '+event.replyTo,'In-Reply-To: <'+event.id+'@example.com>', 'Subject: Re: ECHORICAL',
      'Content-Type: text/plain; charset=UTF-8', ...(auto?['Auto-Submitted: auto-replied']:[]),'',content].join('\r\n')
    return {id,raw:async()=>({raw:Buffer.from(raw).toString('base64url'),labelIds:['INBOX']})}
  }
  assert.equal(await ingest(db,mail,gmail('bad-sender','Sai tài khoản.',{from:'nobody@school.example'}),clock()),'ignored')
  assert.equal(await ingest(db,mail,gmail('bad-dmarc','Thiếu xác thực.',{pass:false}),clock()),'ignored')
  assert.equal(await ingest(db,mail,gmail('auto','Vắng mặt.',{auto:true}),clock()),'ignored')
  assert.equal(await ingest(db,mail,gmail('accepted','Cảm ơn em.\n\nOn Monday, Support wrote:\n> Nội dung trích dẫn.'),clock()),'imported')
  assert.equal(await ingest(db,mail,gmail('accepted','Cảm ơn em.'),clock()),'duplicate')
  const after=(await request('GET','/cases/'+id,undefined,student)).json().item
  assert.equal(after.messages.length,2)
  assert.equal(after.messages[1].source,'gmail')
  assert.equal(after.messages[1].content,'Cảm ơn em.')
  assert.equal(after.unreadCount,1)
  assert.equal((await request('GET','/cases',undefined,teacher)).json().cases[0].waitingSince,null)
  time+=60000
  assert.equal((await request('POST',path,{content:'Em cảm ơn.',key:randomUUID()},student)).statusCode,204)
  assert.equal(await ingest(db,mail,gmail('old-thread','Bản cũ.'),clock()),'ignored')
  assert.equal((await request('POST',path,{content:'Cô nhận được rồi.',key:randomUUID(),status:'responded'},teacher)).statusCode,204)
  assert.equal((await request('POST','/cases/'+id+'/read',{messageId:after.messages[1].id},student)).statusCode,204)
  const current=(await request('GET','/cases/'+id,undefined,student)).json().item
  assert.equal(current.unreadCount,1)
  assert.equal(current.status,'responded')
  assert.equal(current.messages.at(-1).source,'studio')
  const beforeRetry=sent.length
  await deliverOne(db,{...mail,send:async()=>{throw new Error('simulated gmail issue')}},{origin,secret,now:clock()})
  assert.equal(Number((await db.query("SELECT COUNT(*) AS n FROM mail_outbox WHERE last_result='retry'")).rows[0].n),1)
  await deliver()
  assert.ok(sent.length>beforeRetry)
  time+=120000
  await deliver()
  const confirmations=sent.filter(item=>item.title.includes('Hồi âm đã được ghi nhận'))
  assert.equal(confirmations.length,2)
  assert.ok(confirmations.every(item=>!item.replyTo))
  const refreshed=(await request('GET','/cases',undefined,await auth('student'))).json().cases[0]
  assert.equal(refreshed.unreadCount,1)
  const integrations=await request('GET','/integrations',undefined,teacher)
  assert.equal(integrations.statusCode,200)
  assert.deepEqual(integrations.json(),{gmailEnabled:false})
  assert.equal(newText('Vào thứ Hai, Tư vấn đã viết:\n> mail'),null)
  assert.equal(newText('---------- Forwarded message ---------\nĐã gửi'),null)
})

test('guest submissions use an independent browser cookie and stay private',async t=>{
  const db=await openDatabase()
  const app=buildApp({db,origin,env:{GUEST_SCHOOL:'guest-school'}})
  t.after(async()=>{await app.close();await db.close()})
  const request=(method,path,payload,cookie)=>app.inject({method,url:'/api/v1'+path,headers:{origin,...(cookie?{cookie}:{})},payload})
  await provision(db,{email:'teacher@example.com',password,role:'teacher',name:'Teacher',school:'guest-school'})
  const login=await request('POST','/session',{email:'teacher@example.com',password})
  const studio=login.headers['set-cookie'].split(';')[0]
  assert.deepEqual((await request('GET','/guest/cases',undefined,studio)).json().cases,[])
  const begin=await request('POST','/guest/session',undefined,studio)
  assert.equal(begin.statusCode,204)
  assert.match(begin.headers['set-cookie'],/^echo_guest=.*HttpOnly/)
  assert.match(begin.headers['set-cookie'],/Path=\/api\/v1\/guest/)
  const guest=begin.headers['set-cookie'].split(';')[0]
  assert.equal((await request('POST','/guest/session',undefined,guest)).headers['set-cookie'],undefined)
  const result=await request('POST','/guest/cases',{jarId:'talk',values,key:randomUUID()},guest)
  assert.equal(result.statusCode,201,result.body)
  const code=result.json().id
  assert.equal((await request('GET','/session',undefined,guest)).json().user,null)
  assert.equal((await request('GET','/guest/cases/'+code,undefined,studio)).statusCode,404)
  assert.equal((await request('GET','/guest/cases/'+code,undefined,guest)).statusCode,200)
  const stranger=(await request('POST','/guest/session')).headers['set-cookie'].split(';')[0]
  assert.equal((await request('GET','/guest/cases/'+code,undefined,stranger)).statusCode,404)
  assert.equal((await request('PATCH','/cases/'+code,{status:'accepted'},guest)).statusCode,401)
  assert.equal((await request('PATCH','/cases/'+code,{status:'accepted'},studio)).statusCode,204)
  assert.equal((await request('POST','/cases/'+code+'/messages',{content:'Cô đã gửi hồi âm.',key:randomUUID()},studio)).statusCode,204)
  const detail=(await request('GET','/guest/cases/'+code,undefined,studio+'; '+guest)).json().item
  assert.equal(detail.messages[0].content,'Cô đã gửi hồi âm.')
  assert.equal((await request('POST','/guest/cases/'+code+'/read',{messageId:detail.messages[0].id},guest)).statusCode,204)
  assert.equal((await request('GET','/guest/cases',undefined,guest)).json().cases[0].unreadCount,0)
})

test('retired assistant endpoints return 404',async t=>{
  const app=buildApp({origin,env:{}})
  t.after(()=>app.close())
  for (const path of ['/assistant/place','/assistant/draft','/guest/inbox-link','/miniapp/session','/miniapp/urgent-support']) {
    const response=await app.inject({method:'POST',url:'/api/v1'+path,headers:{origin}})
    assert.equal(response.statusCode,404,path)
  }
})

