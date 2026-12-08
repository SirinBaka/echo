import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { buildApp } from './app.mjs'
import { provision } from './accounts.mjs'
import { openDatabase } from './db.mjs'
import { deliverSupportPush, scheduleSupportReminders } from './support-background.mjs'
import { deliverOne } from './mail.mjs'
import { intervalMinutes } from './smart-queue.mjs'

const origin='https://staging.example.test'
const secret='only-for-the-local-test-abcdefghijklmnopqrstuvwxyz'
const password='Synthetic-password-123!'
const marker='Nội dung riêng của yêu cầu thử nghiệm'
const env={GUEST_SCHOOL:'school',ECHO_JOURNEY_ENABLED:'1',SMART_QUEUE_ENABLED:'1',SMART_QUEUE_AGING_MINUTES:'5',
  URGENT_SUPPORT_ENABLED:'1',URGENT_WORKFLOW_APPROVED:'1',URGENT_TEACHER_EMAIL:'teacher@example.test',URGENT_REMINDER_MINUTES:'5',
  SUPPORT_BACKGROUND_NOTIFICATIONS_ENABLED:'1',SUPPORT_UNREAD_REMINDER_MINUTES:'5',
  SAFETY_CENTER_ENABLED:'1',SAFETY_WORKFLOW_APPROVED:'1',SAFETY_DETECTION_ENABLED:'1',
  SAFETY_RULES_JSON:JSON.stringify({version:'test-v1',rules:[{category:'safety',phrases:[marker]}]})}

test('journey consent, queue ordering, urgent acknowledgement, worker and private storage',async t=>{
  const db=await openDatabase()
  let now=new Date('2026-06-01T00:00:00Z')
  const app=buildApp({db,origin,env,clock:()=>now})
  t.after(async()=>{await app.close();await db.close()})
  const call=(method,path,payload,cookie)=>app.inject({method,url:'/api/v1'+path,payload,headers:{origin,...(cookie?{cookie}:{})}})
  async function expect(method,path,status,payload,cookie) {
    const result=await call(method,path,payload,cookie)
    assert.equal(result.statusCode,status,method+' '+path+' '+result.body)
    return result
  }
  const cookieOf=r=>r.headers['set-cookie'].split(';')[0]
  async function signIn(email) {
    await provision(db,{email,password,school:'school',role:'teacher',name:email.split('@')[0],officeEmail:email})
    return cookieOf(await expect('POST','/session',200,{email,password}))
  }
  const teacher=await signIn('teacher@example.test')
  const peer=await signIn('peer@example.test')
  assert.deepEqual((await expect('GET','/guest/urgent-support',200)).json(),{requests:[]})
  await expect('POST','/guest/urgent-support',401,{key:randomUUID()})
  const guest=cookieOf(await expect('POST','/guest/session',204))
  const stranger=cookieOf(await expect('POST','/guest/session',204))
  async function jar(cookie=guest) {
    return (await expect('POST','/guest/cases',201,{jarId:'talk',key:randomUUID(),values:{anonymous:'true',message:'Hồ sơ thử.'}},cookie)).json().id
  }
  const old=await jar()
  const foreign=await jar(stranger)
  await expect('PUT','/guest/journey',204,{active:true},guest)
  const recent=await jar()
  const mine=(await expect('GET','/guest/journey',200,undefined,guest)).json()
  const echo=mine.profile.code
  assert.match(echo,/^ECHO-[A-F0-9]{12}$/)
  assert.equal(mine.cases.find(item=>item.code===old).linked,false)
  assert.equal(mine.cases.find(item=>item.code===recent).linked,true)
  await expect('PUT','/guest/journey/cases/'+foreign,404,{linked:true},guest)
  await expect('PUT','/guest/journey/cases/'+old,204,{linked:true},guest)
  await expect('GET','/teacher/journeys/'+echo,404,undefined,teacher)
  await expect('POST','/teacher/smart-queue/'+recent+'/claim',204,undefined,teacher)
  const detail=(await expect('GET','/teacher/journeys/'+echo,200,undefined,teacher)).json()
  assert.deepEqual(detail.cases.map(item=>item.code),[recent])
  assert.ok(detail.events.some(event=>event.kind==='accepted'))
  await expect('GET','/teacher/journeys/'+echo,404,undefined,peer)
  await expect('PUT','/guest/journey',204,{active:false},guest)
  await expect('GET','/teacher/journeys/'+echo,404,undefined,teacher)
  await expect('PUT','/guest/journey',204,{active:true},guest)
  assert.equal((await expect('GET','/guest/journey',200,undefined,guest)).json().profile.code,echo)

  await expect('PATCH','/teacher/smart-queue/'+recent,404,{priority:1},peer)
  await expect('PATCH','/teacher/smart-queue/'+recent,204,{priority:1,followUpAt:new Date(+now+300000).toISOString()},teacher)
  const urgentBody={key:randomUUID(),message:marker}
  const urgent=(await expect('POST','/guest/urgent-support',201,urgentBody,guest)).json()
  assert.equal(urgent.status,'submitted')
  assert.equal(urgent.acknowledgedAt,null)
  assert.equal((await expect('POST','/guest/urgent-support',200,urgentBody,guest)).json().code,urgent.code)
  assert.equal((await expect('GET','/guest/urgent-support',200,undefined,stranger)).json().requests.length,0)
  await expect('PATCH','/teacher/urgent-support/'+urgent.code,404,{status:'acknowledged'},peer)
  await expect('PATCH','/guest/urgent-support/'+urgent.code,400,{status:'acknowledged'},guest)
  now=new Date(+now+360000)
  const queue=(await expect('GET','/teacher/smart-queue?limit=40',200,undefined,teacher)).json()
  assert.equal(queue.items[0].code,urgent.code)
  assert.equal(queue.items[0].priority,0)
  assert.equal(queue.items[0].hasSafetyFlag,true)
  assert.equal(queue.items[0].echoCode,echo)
  assert.equal(queue.items.find(item=>item.code===recent).priority,1)
  assert.equal(queue.items.find(item=>item.code===old).priority,2)
  assert.equal(queue.counts.urgent,1)
  assert.equal(queue.counts.safety,1)
  const peerQueue=(await expect('GET','/teacher/smart-queue',200,undefined,peer)).json()
  assert.ok(peerQueue.items.every(item=>item.code!==urgent.code && !item.echoCode))
  assert.ok(!JSON.stringify(queue).includes(marker))

  await scheduleSupportReminders(db,env,now)
  await scheduleSupportReminders(db,env,now)
  const outbox=(await db.query("SELECT kind FROM mail_outbox WHERE kind IN ('urgent','urgent_reminder')")).rows
  assert.deepEqual(outbox.map(item=>item.kind).sort(),['urgent','urgent_reminder'])
  const teacherNotifications=(await expect('GET','/notifications',200,undefined,teacher)).json().notifications
  assert.equal(teacherNotifications.filter(item=>item.type==='URGENT_SUPPORT_REMINDER').length,1)
  assert.equal(teacherNotifications.filter(item=>item.type==='SUPPORT_FOLLOWUP_DUE').length,1)
  await expect('PATCH','/teacher/urgent-support/'+urgent.code,204,{status:'acknowledged'},teacher)
  const changed=(await expect('GET','/guest/urgent-support',200,undefined,guest)).json().requests[0]
  assert.equal(changed.status,'acknowledged')
  assert.ok(changed.acknowledgedAt)
  now=new Date(+now+360000)
  await scheduleSupportReminders(db,env,now)
  assert.equal((await db.query('SELECT reminder_count,next_reminder_at FROM urgent_support_requests')).rows[0].next_reminder_at,null)
  assert.equal((await db.query("SELECT COUNT(*)::int AS n FROM mail_outbox WHERE kind='urgent_reminder'")).rows[0].n,1)
  const pushes=[]
  const push=async (_db,_env,user,payload)=>{pushes.push({user,...payload});return {sent:payload.body.includes('cần ưu tiên xem xét')?0:1}}
  while (await deliverSupportPush(db,env,now,push)) {}
  assert.ok(pushes.some(item=>item.url==='/urgent-support'&&item.body.includes('tiếp nhận')))
  assert.ok(pushes.every(item=>!item.body.includes(marker)))
  assert.equal(pushes.filter(item=>item.body.includes('đang chờ tiếp nhận')).length,0)
  assert.equal(new Set(pushes.map(item=>item.tag)).size,pushes.length)
  const mail=[]
  for(let i=0;i<15&&await deliverOne(db,{mailbox:'sender@example.test',send:async event=>mail.push(event)},
    {origin,secret,now,gmailEnabled:true,replyEnabled:false});i++) {}
  assert.ok(mail.some(item=>item.body.endsWith('/teacher/support-queue')&&!item.replyTo))
  assert.ok(mail.every(item=>!item.body.includes(marker)))

  await db.transaction(async(q,exec)=>{
    const tables='student_journeys,journey_case_links,support_queue_controls,urgent_support_requests'
    await exec('CREATE ROLE support_untrusted; GRANT SELECT ON '+tables+' TO support_untrusted; SET LOCAL ROLE support_untrusted')
    for(const table of tables.split(',')) assert.deepEqual((await q('SELECT 1 FROM '+table)).rows,[])
  })
})

test('bounded scheduler configuration and service-worker notification navigation',async()=>{
  assert.equal(intervalMinutes('4',30),30)
  assert.equal(intervalMinutes('17',30),17)
  assert.equal(intervalMinutes('NaN',30),30)
  const handlers=new Map()
  const shown=[]
  const opened=[]
  const self={location:{origin},registration:{showNotification:async (...args)=>shown.push(args)},
    clients:{matchAll:async()=>[],openWindow:async url=>opened.push(url)},addEventListener:(event,fn)=>handlers.set(event,fn)}
  vm.runInNewContext(await readFile(new URL('../public/sw.js',import.meta.url),'utf8'),{self,URL})
  let work
  handlers.get('push')({data:{json:()=>({title:'ECHORICAL',body:'Đã có cập nhật.',url:'/urgent-support',tag:'fixture'})},waitUntil:value=>work=value})
  await work
  assert.equal(shown[0][1].data.url,'/urgent-support')
  handlers.get('notificationclick')({notification:{data:shown[0][1].data,close(){}},waitUntil:value=>work=value})
  await work
  assert.equal(opened[0],origin+'/urgent-support')
})
