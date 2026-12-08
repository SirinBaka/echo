import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { get } from 'node:http'
import test from 'node:test'
import { provision } from './accounts.mjs'
import { buildApp } from './app.mjs'
import { openDatabase } from './db.mjs'
import { availability } from './teacher-presence.mjs'
import { matchSafetyRule } from './coordination.mjs'
import { publishEvent } from './notifications.mjs'

const origin='https://staging.example.test'
const password='Test-suite-password-123!'
const marker='can xem them noi dung nay'
const env={
  GUEST_SCHOOL:'echo-test',ECHO_IDENTITY_ENABLED:'1',PRIVACY_LEVELS_ENABLED:'1',
  TEACHER_PRESENCE_ENABLED:'1',TEACHER_PRESENCE_EMAIL:'teacher@example.test',SUPPORT_TOOLKIT_ENABLED:'1',
  REFLECTION_LAB_ENABLED:'1',ASSESSMENT_CONTENT_APPROVED:'1',MOONLIT_SUPPORT_ENABLED:'1',
  SAFETY_CENTER_ENABLED:'1',SAFETY_WORKFLOW_APPROVED:'1',REFERRAL_ENABLED:'1',REFERRAL_WORKFLOW_APPROVED:'1',
  SAFETY_RULES_JSON:JSON.stringify({version:'test-v1',rules:[{category:'safety',phrases:[marker]}]}),
  AUTHORIZED_REFERRAL_RECIPIENTS_JSON:JSON.stringify([{id:'specialist',label:'Đơn vị thử nghiệm',school:'echo-test'}]),
}
const tokenHash=value=>createHash('sha256').update(value).digest('hex')

test('ECHO 360 ownership, disclosure, recovery, presence, toolkit and coordination',async t=>{
  const db=await openDatabase()
  let now=new Date('2026-05-04T02:00:00.000Z')
  const app=buildApp({db,origin,clock:()=>now,env})
  t.after(async()=>{await app.close();await db.close()})
  const request=(method,path,payload,cookie)=>app.inject({method,url:'/api/v1'+path,headers:{origin,...(cookie?{cookie}:{})},payload})
  const cookieOf=response=>response.headers['set-cookie']?.split(';')[0]
  async function login(email,school='echo-test') {
    await provision(db,{email,password,school,name:'Teacher',role:'teacher'})
    const response=await request('POST','/session',{email,password})
    assert.equal(response.statusCode,200,response.body)
    return cookieOf(response)
  }
  const teacher=await login('teacher@example.test')
  const peer=await login('peer@example.test')
  const guest=cookieOf(await request('POST','/guest/session'))
  const another=cookieOf(await request('POST','/guest/session'))
  const submitted=await request('POST','/guest/cases',{jarId:'talk',key:randomUUID(),values:{message:marker,anonymous:'true'}},guest)
  assert.equal(submitted.statusCode,201,submitted.body)
  const id=submitted.json().id
  const casePath='/cases/'+id
  const guestCase='/guest'+casePath
  assert.equal((await request('GET',guestCase,undefined,another)).statusCode,404)
  assert.equal((await request('GET',guestCase)).statusCode,404)
  assert.deepEqual((await request('GET','/teacher/safety',undefined,teacher)).json().flags,[])

  const consent={confirmed:true,noticeVersion:'echo-privacy-v1'}
  const disclose=(body,cookie=guest)=>request('PUT',guestCase+'/privacy',{...consent,...body},cookie)
  assert.equal((await disclose({level:2,fields:{className:'10A2'}},another)).statusCode,404)
  assert.equal((await disclose({level:1,fields:{fullName:'Học sinh thử nghiệm'}})).statusCode,400)
  assert.equal((await disclose({level:2,fields:{className:'10A2'}})).statusCode,200)
  assert.equal((await disclose({level:3,fields:{fullName:'Học sinh thử nghiệm'},confirmed:false})).statusCode,400)
  assert.equal((await disclose({level:3,fields:{fullName:'Học sinh thử nghiệm'}})).statusCode,200)
  assert.equal((await request('GET',casePath,undefined,teacher)).json().item.privacy,undefined)
  assert.equal((await request('PATCH',casePath,{status:'accepted'},teacher)).statusCode,204)
  assert.equal((await request('GET',casePath,undefined,peer)).statusCode,404)
  assert.equal((await request('GET',casePath,undefined,teacher)).json().item.privacy.fields.fullName,'Học sinh thử nghiệm')
  assert.equal((await disclose({level:1,fields:{grade:'10'}})).statusCode,200)
  assert.deepEqual((await request('GET',casePath,undefined,teacher)).json().item.privacy.fields,{grade:'10'})
  const history=(await db.query('SELECT previous_level,level,field_names FROM identity_disclosure_history ORDER BY previous_level NULLS FIRST')).rows
  assert.deepEqual(history.map(item=>[item.previous_level,item.level,item.field_names]),[[null,2,['className']],[2,3,['fullName']],[3,1,['grade']]])

  assert.equal((await request('POST','/guest/recovery/key',undefined,teacher)).statusCode,401)
  const issue=await request('POST','/guest/recovery/key',undefined,guest)
  assert.equal(issue.statusCode,200)
  const {key}=issue.json()
  assert.equal(issue.headers['cache-control'],'no-store')
  assert.deepEqual((await db.query('SELECT key_hash FROM recovery_credentials')).rows,[{key_hash:tokenHash(key)}])
  assert.equal((await request('POST','/guest/recovery',{key:id})).statusCode,400)
  const attempts=await Promise.all([request('POST','/guest/recovery',{key}),request('POST','/guest/recovery',{key})])
  assert.deepEqual(attempts.map(response=>response.statusCode).sort(),[200,401])
  const recovered=attempts.find(response=>response.statusCode===200)
  assert.match(recovered.headers['set-cookie'],/HttpOnly; SameSite=Strict; Max-Age=\d+; Secure/)
  assert.notEqual(recovered.json().key,key)
  const replacement=cookieOf(recovered)
  assert.equal((await request('GET',guestCase,undefined,guest)).statusCode,404)
  assert.equal((await request('GET',guestCase,undefined,replacement)).statusCode,200)
  for (let i=0;i<9;i++) await request('POST','/guest/recovery',{key})
  assert.equal((await request('POST','/guest/recovery',{key:recovered.json().key})).statusCode,429)

  const flags=(await request('GET','/teacher/safety',undefined,teacher)).json().flags
  assert.equal(flags.length,1)
  assert.equal(flags[0].ruleVersion,'test-v1')
  assert.equal((await request('PATCH','/teacher/safety/'+flags[0].id,{current:'awaiting_review',status:'reviewed',note:''},peer)).statusCode,404)
  assert.equal((await request('PATCH','/teacher/safety/'+flags[0].id,{current:'awaiting_review',status:'reviewed',note:'Đã kiểm tra'},teacher)).statusCode,204)
  assert.equal((await request('GET','/teacher/safety/'+flags[0].id+'/history',undefined,teacher)).json().history[0].status,'reviewed')

  const referralPath=casePath+'/referrals'
  const draft={destination:'specialist',reason:'coordination',confirmed:true,key:randomUUID()}
  assert.equal((await request('POST',referralPath,draft,peer)).statusCode,404)
  assert.equal((await request('POST',referralPath,draft,teacher)).statusCode,204)
  assert.equal((await request('POST',referralPath,draft,teacher)).statusCode,204)
  const referrals=(await request('GET',referralPath,undefined,teacher)).json().requests
  assert.equal(referrals.length,1)
  assert.equal(referrals[0].status,'drafted')
  assert.equal((await request('PATCH',referralPath+'/'+referrals[0].id,{status:'pending_approval'},teacher)).statusCode,204)
  assert.equal((await request('PATCH',referralPath+'/'+referrals[0].id,{status:'submitted'},teacher)).statusCode,400)

  const supportCard={kind:'assessment_before',key:randomUUID()}
  assert.equal((await request('POST',casePath+'/support-cards',supportCard,peer)).statusCode,404)
  assert.equal((await request('POST',casePath+'/support-cards',supportCard,teacher)).statusCode,204)
  assert.equal((await request('POST',casePath+'/support-cards',supportCard,teacher)).statusCode,204)
  const messages=(await request('GET',guestCase,undefined,replacement)).json().item.messages
  assert.equal(messages.length,1)
  assert.equal(messages[0].supportCard,'assessment_before')
  const responsePath=guestCase+'/support-cards/'+messages[0].id+'/response'
  assert.equal((await request('PUT',responsePath,{stress:8},another)).statusCode,404)
  assert.equal((await request('PUT',responsePath,{stress:11},replacement)).statusCode,400)
  assert.equal((await request('PUT',responsePath,{stress:8},replacement)).statusCode,204)
  assert.equal((await request('PUT',responsePath,{stress:3},replacement)).statusCode,204)
  const assigned=(await request('GET',casePath,undefined,teacher)).json().item
  assert.deepEqual(assigned.messages[0].cardResponse.answers,{stress:8})
  const analyticsResponse=await request('GET','/teacher/reflection-analytics',undefined,teacher)
  assert.equal(analyticsResponse.statusCode,200,analyticsResponse.body)
  const analytics=analyticsResponse.json()
  assert.equal(analytics.beforeCount,1)
  assert.equal(analytics.meanBefore,null)
  const alerts=(await request('GET','/notifications',undefined,teacher)).json().notifications
  assert.equal(alerts.filter(alert=>alert.type==='ASSESSMENT_RECEIVED').length,1)
  assert.ok(alerts.every(alert=>!JSON.stringify(alert).includes(marker)))

  assert.equal((await request('GET','/teacher-presence')).json().status,'offline')
  assert.equal((await request('PUT','/teacher/presence',{status:'available'},replacement)).statusCode,401)
  assert.equal((await request('PUT','/teacher/presence',{status:'available'},teacher)).statusCode,204)
  assert.equal((await request('GET','/teacher-presence')).json().status,'available')
  now=new Date(+now+100000)
  assert.equal((await request('POST','/teacher/presence/heartbeat',undefined,teacher)).statusCode,204)
  assert.equal((await request('GET','/teacher-presence')).json().status,'offline')

  const resourcePath='/teacher/support-resources'
  const resource={title:'Tài liệu thử',description:'Chỉ dùng để kiểm thử.',category:'school',url:'https://example.test/support'}
  assert.equal((await request('POST',resourcePath,resource,teacher)).statusCode,204)
  const resourceEntry=(await request('GET',resourcePath,undefined,teacher)).json().resources[0]
  const resourceId=resourceEntry.id
  const publish={approved:true,publish:true,updatedAt:resourceEntry.updatedAt}
  assert.deepEqual((await request('GET','/support-resources')).json().resources,[])
  assert.equal((await request('PATCH',resourcePath+'/'+resourceId,publish,peer)).statusCode,404)
  assert.equal((await request('PATCH',resourcePath+'/'+resourceId,publish,teacher)).statusCode,204)
  assert.equal((await request('GET','/support-resources')).json().resources.length,1)
  assert.equal((await request('PUT',resourcePath+'/'+resourceId,{...resource,title:'Bản sửa'},teacher)).statusCode,204)
  assert.deepEqual((await request('GET','/support-resources')).json().resources,[])

  const privacyRequest={jarId:'talk',key:randomUUID(),values:{message:'Một lời nhắn riêng.',anonymous:'false',contact:'contact not selected'},
    privacy:{...consent,level:2,fields:{grade:'11'}}}
  const opened=await request('POST','/guest/cases',privacyRequest,replacement)
  assert.equal(opened.statusCode,201,opened.body)
  const openedId=opened.json().id
  assert.equal((await request('POST','/guest/cases',privacyRequest,replacement)).json().id,openedId)
  const openedCase=(await request('GET','/guest/cases/'+openedId,undefined,replacement)).json().item
  assert.deepEqual(openedCase.privacy.fields,{grade:'11'})
  assert.equal(openedCase.anonymity,'Chia sẻ thông tin lớp')
  assert.equal((await request('GET','/guest/cases',undefined,replacement)).json().cases.find(item=>item.id===openedId).anonymity,'Chia sẻ thông tin lớp')
  assert.ok(openedCase.answers.every(answer=>answer.text!=='contact not selected'))
  const reviews=(await request('GET','/notifications',undefined,teacher)).json().notifications
  assert.equal(reviews.filter(item=>item.type==='NEW_OFFLINE_MESSAGE'&&item.caseCode===openedId).length,1)

  await db.transaction(async(query,exec)=>{
    const privateTables=['accounts','sessions','cases','messages','notifications','recovery_credentials','case_privacy','support_card_responses','safety_flags','referral_requests']
    await exec('CREATE ROLE echo_untrusted; GRANT SELECT ON '+privateTables.join(',')+' TO echo_untrusted; SET LOCAL ROLE echo_untrusted')
    for (const table of privateTables) {
      assert.deepEqual((await query('SELECT 1 FROM '+table)).rows,[],table)
    }
  })
})

test('working-hours exceptions and approved Vietnamese phrase matching',()=>{
  const now=new Date('2026-05-04T02:00:00Z')
  const row={status:'available',heartbeat_at:now,schedule:{
    weekly:[[],[{start:'08:30',end:'10:00'}],[{start:'08:00',end:'10:00'}],[],[],[],[]],
    exceptions:[{date:'2026-05-04',windows:[]}],
  }}
  assert.deepEqual(availability(row,now),{status:'offline',nextAt:'2026-05-05T01:00:00.000Z'})
  const rules={rules:[{category:'safety',phrases:['cần xem thêm'],exclude:['không cần xem thêm']}]}
  assert.equal(matchSafetyRule(rules,'CẦN XEM THÊM!')?.category,'safety')
  assert.equal(matchSafetyRule(rules,'Không cần xem thêm.'),undefined)
})

test('ECHO 360 routes are opt-in on the server',async t=>{
  const app=buildApp({origin,env:{}})
  t.after(()=>app.close())
  const flags=(await app.inject('/api/v1/features')).json()
  assert.ok(Object.values(flags).every(value=>value===false))
  const paths=[['POST','/guest/recovery'],['GET','/teacher-presence'],['GET','/teacher/safety'],
    ['GET','/teacher/reflection-analytics'],['GET','/support-resources'],['GET','/cases/LTV-001/referrals']]
  for (const [method,path] of paths) {
    assert.equal((await app.inject({method,url:'/api/v1'+path,headers:{origin}})).statusCode,404,path)
  }
})

test('guest SSE emits only authorized events and closes when the old session is revoked',async t=>{
  const db=await openDatabase()
  const app=buildApp({db,origin,env})
  t.after(async()=>{await app.close();await db.close()})
  const session=await app.inject({method:'POST',url:'/api/v1/guest/session',headers:{origin}})
  const cookie=session.headers['set-cookie'].split(';')[0]
  const issue=await app.inject({method:'POST',url:'/api/v1/guest/recovery/key',headers:{origin,cookie}})
  const {rows:[account]}=await db.query('SELECT id FROM accounts')
  await app.listen({port:0,host:'127.0.0.1'})
  await new Promise((resolve,reject)=>{
    let payload=''
    let sent=false
    const client=get(`http://127.0.0.1:${app.server.address().port}/api/v1/guest/events`,{headers:{cookie}},response=>{
      assert.equal(response.statusCode,200)
      response.setEncoding('utf8')
      response.on('error',reject)
      response.on('data',chunk=>{
        payload+=chunk
        if (!sent && payload.includes(': connected')) {
          sent=true
          publishEvent({kind:'message',userId:randomUUID(),caseCode:'LTV-999'})
          publishEvent({kind:'message',userId:account.id,caseCode:'LTV-001'})
        }
        if (!payload.includes('LTV-001') || sent==='revoking') return
        sent='revoking'
        void (async()=>{
          const result=await app.inject({method:'POST',url:'/api/v1/guest/recovery',headers:{origin},payload:{key:issue.json().key}})
          assert.equal(result.statusCode,200)
          publishEvent({kind:'message',userId:account.id,caseCode:'LTV-002'})
        })().catch(reject)
      })
      response.once('end',()=>{
        try {
          assert.match(payload,/LTV-001/)
          assert.doesNotMatch(payload,/LTV-999|LTV-002/)
          resolve()
        } catch (error) {reject(error)}
      })
    })
    client.on('error',reject)
    client.setTimeout(5000,()=>client.destroy(new Error('SSE test timed out')))
  })
})
