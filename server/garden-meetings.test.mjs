import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { buildApp } from './app.mjs'
import { openDatabase } from './db.mjs'
import { provision } from './accounts.mjs'
import { defaults, schedulePreview } from './appointment-availability.mjs'
import { deliverAppointmentRequest, notifyAppointmentReminders } from './appointment-mail.mjs'

const origin='http://localhost:5174'
const password='Meetings-QA-Password!'
const confirmed='Trực tiếp tại trường'
const monday=new Date('2026-12-07T00:00:00Z')
const rules={...defaults,enabled:true,buffer:10,duration:30,daily:3,online:true,location:'Phòng tư vấn thử nghiệm',
  weekly:[{weekday:1,start:'09:00',end:'12:00'},{weekday:2,start:'09:00',end:'11:00'}],
  exceptions:[{kind:'block',start:'2026-12-07T09:40:00+07:00',end:'2026-12-07T10:10:00+07:00'}]}

test('availability uses real Vietnam times, buffer, minimum notice and exceptions',()=>{
  const result=schedulePreview({...rules,notice:120},monday,monday,new Date('2026-12-08T00:00:00+07:00'))
  assert.deepEqual(result.map(([start])=>new Date(start).toISOString()),[
    '2026-12-07T02:00:00.000Z','2026-12-07T03:20:00.000Z','2026-12-07T04:00:00.000Z'])
  const replacement={...rules,exceptions:[{kind:'replace',start:'2026-12-07T14:00:00+07:00',end:'2026-12-07T15:00:00+07:00'}]}
  assert.deepEqual(schedulePreview(replacement,monday,monday,new Date('2026-12-08T00:00:00+07:00')).map(([start])=>new Date(start).toISOString()),['2026-12-07T07:00:00.000Z'])
})

test('Garden Meetings without support cases, role boundaries, two-way reschedule and reminder lifecycle',async t=>{
  const db=await openDatabase()
  let now=+monday
  const clock=()=>new Date(now)
  const env={GUEST_SCHOOL:'test-school'}
  const app=buildApp({db,origin,env,clock})
  t.after(async()=>{await app.close();await db.close()})
  for(const [name,school] of [['teacher','test-school'],['other','other-school']])
    await provision(db,{email:name+'@example.test',password,name,role:'teacher',school,officeEmail:name+'@example.test'})
  const call=(method,path,cookie,payload)=>app.inject({method,url:'/api/v1'+path,headers:{origin,...(cookie?{cookie}:{})},payload})
  const check=(response,status)=>{assert.equal(response.statusCode,status,response.body);return response}
  const cookie=response=>response.headers['set-cookie'].split(';')[0]
  const staff=async name=>cookie(check(await call('POST','/session',undefined,{email:name+'@example.test',password}),200))
  const guest=async()=>cookie(check(await call('POST','/guest/session'),204))
  const teacher=await staff('teacher'), otherTeacher=await staff('other'), a=await guest(), b=await guest()
  const settings='/studio/meeting-settings'
  check(await call('PUT',settings,a,rules),401)
  check(await call('PUT',settings,teacher,rules),200)
  const options='/guest/meetings/availability?from=2026-12-07&to=2026-12-09'
  const list=()=>call('GET',options).then(r=>check(r,200).json().slots)
  const slots=await list()
  assert.equal(slots.length,6)
  assert.equal(slots.some(slot=>new Date(slot.startsAt).toISOString()==='2026-12-07T02:40:00.000Z'),false)
  assert.deepEqual(Object.keys(slots[0]).sort(),['endsAt','id','startsAt'])
  const request=(slot,session,key=randomUUID())=>call('POST','/guest/appointments',session,{slotId:slot.id,type:confirmed,note:'Ghi chú thử riêng tư',key})
  const key=randomUUID()
  const initial=await Promise.all([request(slots[0],a,key),request(slots[0],b)])
  assert.deepEqual(initial.map(response=>response.statusCode).sort(),[200,409])
  const owner=initial[0].statusCode===200?a:b, notOwner=owner===a?b:a
  const id=initial.find(response=>response.statusCode===200).json().id
  if(owner===a)assert.equal(check(await request(slots[0],owner,key),200).json().id,id)
  const student='/guest/meetings/'+id, studio='/studio/meetings/'+id
  const get=(path,session)=>call('GET',path,session).then(r=>check(r,200).json())
  check(await call('GET',student,notOwner),404)
  check(await call('GET',studio,otherTeacher),404)
  check(await call('POST',student+'/actions',owner,{action:'complete'}),403)
  assert.match((await get(student,owner)).item.code,/^APT-2026-\d{6,}$/)
  assert.equal((await get('/studio/meeting-summary',teacher)).pending,1)
  assert.equal((await get('/guest/meetings/me?filter=pending&page=1',owner)).items[0].id,id)
  const sent=[]
  const fake={sent:async id=>sent.some(entry=>entry.id===id),send:async entry=>sent.push(entry)}
  assert.equal(await deliverAppointmentRequest(db,fake,{origin,now:clock()}),true)
  assert.equal(sent.length,1)
  assert.equal(sent[0].body.includes('Ghi chú thử riêng tư'),false)
  check(await call('PATCH','/studio/appointments/'+id,teacher,{status:'confirmed'}),204)
  assert.equal((await get(student,owner)).item.location,rules.location)

  const studentAction=payload=>call('POST',student+'/actions',owner,payload)
  const teacherAction=payload=>call('POST',studio+'/actions',teacher,payload)
  check(await studentAction({action:'propose',slotId:slots[1].id,message:'Đề xuất thử.'}),204)
  let proposed=(await get(studio,teacher)).proposal
  assert.equal((await get(student,owner)).item.slotId,slots[0].id)
  check(await studentAction({action:'accept',proposalId:proposed.id}),409)
  const competing=check(await request(slots[1],notOwner),200).json().id
  check(await teacherAction({action:'accept',proposalId:proposed.id}),409)
  assert.equal((await get(student,owner)).item.slotId,slots[0].id)
  check(await call('PATCH','/guest/appointments/'+competing,notOwner,{}),204)
  check(await teacherAction({action:'accept',proposalId:proposed.id}),204)
  assert.equal((await get(student,owner)).item.slotId,slots[1].id)
  assert.equal((await get(student,owner)).history.at(-1).status,'rescheduled')
  let reminder=(await db.query('SELECT generation,result FROM appointment_reminders WHERE appointment_id=$1',[id])).rows[0]
  assert.deepEqual(reminder,{generation:1,result:'pending'})

  check(await teacherAction({action:'propose',slotId:slots[2].id}),204)
  proposed=(await get(student,owner)).proposal
  check(await studentAction({action:'accept',proposalId:proposed.id}),204)
  assert.equal((await get(student,owner)).item.slotId,slots[2].id)
  await Promise.all([notifyAppointmentReminders(db,{},clock()),notifyAppointmentReminders(db,{},clock())])
  assert.equal((await db.query("SELECT COUNT(*)::integer AS n FROM notifications WHERE related_appointment_id=$1 AND notification_type='APPOINTMENT_REMINDER'",[id])).rows[0].n,2)
  check(await call('PATCH','/guest/appointments/'+id,owner,{}),204)
  reminder=(await db.query('SELECT generation,result FROM appointment_reminders WHERE appointment_id=$1',[id])).rows[0]
  assert.deepEqual(reminder,{generation:2,result:'closed'})
  const completed=check(await request(slots[0],owner),200).json().id
  check(await call('PATCH','/studio/appointments/'+completed,teacher,{status:'confirmed'}),204)
  check(await call('POST','/studio/meetings/'+completed+'/actions',teacher,{action:'complete'}),409)
  now=Date.parse(slots[0].endsAt)
  check(await call('POST','/studio/meetings/'+completed+'/actions',teacher,{action:'complete'}),204)
  assert.equal((await get('/guest/meetings/me?filter=completed',owner)).items[0].id,completed)
  const analytics=await get('/studio/meeting-analytics?from=2026-12-07&to=2026-12-08',teacher)
  assert.equal(analytics.rows.find(row=>row.status==='completed').minutes,30)
  assert.ok(analytics.hours.length>0)
  assert.equal((await db.query('SELECT count(*)::integer AS n FROM cases')).rows[0].n,0)
  assert.equal((await db.query('SELECT count(*)::integer AS n FROM messages')).rows[0].n,0)
  await db.query('CREATE ROLE meeting_external')
  await db.query('GRANT SELECT ON appointments,appointment_settings,appointment_history TO meeting_external')
  await db.transaction(async q=>{
    await q('SET LOCAL ROLE meeting_external')
    assert.deepEqual((await q('SELECT id FROM appointments')).rows,[])
    assert.deepEqual((await q('SELECT teacher_id FROM appointment_settings')).rows,[])
  })
  const disabled=buildApp({db,origin,env:{...env,APPOINTMENTS_ENABLED:'0'},clock})
  t.after(()=>disabled.close())
  check(await disabled.inject({method:'POST',url:'/api/v1/guest/appointments',headers:{origin,cookie:owner},
    payload:{slotId:slots[0].id,type:confirmed,note:'',key:randomUUID()}}),409)
  check(await disabled.inject({method:'GET',url:'/api/v1'+student,headers:{cookie:owner}}),200)
})
