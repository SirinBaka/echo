import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { openDatabase } from './db.mjs'
import { provision } from './accounts.mjs'
import { buildApp } from './app.mjs'
import { overdue } from './cases.mjs'
import { deliverOne } from './mail.mjs'
import { deliverAppointmentReminder } from './appointment-mail.mjs'
import { expireHolds } from './operations.mjs'

const origin='http://localhost:5174'
const password='Local-test-operations!2026'
const talk={message:'Tâm sự hư cấu.',wish:'Mong muốn được phản hồi',anonymous:'true',contact:''}
test('operations, reminders, private storage, CMS and appointment conflicts',async t=>{
  const db=await openDatabase()
  let time=Date.parse('2026-03-01T02:00:00Z')
  const clock=()=>new Date(time)
  const app=buildApp({db,origin,clock,env:{GUEST_SCHOOL:'sample'}})
  t.after(async()=>{await app.close();await db.close()})
  for(const [email,role,school] of [['admin','admin','sample'],['teacher','teacher','sample'],['editor','editor','sample'],['other','admin','another']])
    await provision(db,{email:email+'@example.test',officeEmail:role==='teacher'?'office@example.test':undefined,password,role,name:email,school})
  const call=(method,path,cookie,body,source=origin)=>app.inject({method,url:'/api/v1'+path,headers:{origin:source,...(cookie?{cookie}:{})},payload:body})
  const checked=(r,status)=>{assert.equal(r.statusCode,status,r.body);return r}
  const cookie=r=>r.headers['set-cookie'].split(';')[0]
  const sign=async user=>cookie(checked(await call('POST','/session',undefined,{email:user+'@example.test',password}),200))
  let admin=await sign('admin'), teacher=await sign('teacher')
  const student=cookie(await call('POST','/guest/session'))
  const otherStudent=cookie(await call('POST','/guest/session'))
  checked(await call('POST','/guest/session',undefined,undefined,'https://foreign.example'),403)
  const teacherId=(await db.query("SELECT id FROM accounts WHERE email='teacher@example.test'")).rows[0].id
  checked(await call('PUT','/admin/duty',admin,{teacherId}),204)
  const caseId=checked(await call('POST','/guest/cases',student,{jarId:'talk',values:talk,key:randomUUID()}),201).json().id
  const overview=checked(await call('GET','/admin/overview',admin),200).json()
  assert.equal(overview.cases[0].code,caseId)
  assert.equal(JSON.stringify(overview).includes(talk.message),false)
  assert.equal((await call('GET','/cases/'+caseId,admin)).statusCode,404)
  assert.deepEqual((await call('GET','/admin/overview',await sign('other'))).json().cases,[])
  checked(await call('POST','/guest/personal',student,{action:'saveJournal',id:randomUUID(),date:'2026-03-01',mood:null,note:'Trang riêng.',decoration:'sage'}),200)
  assert.deepEqual((await call('GET','/guest/personal',otherStudent)).json().journal,[])
  const lavender=randomUUID(), dandelion=randomUUID()
  const changePlant=body=>call('POST','/guest/personal',student,body)
  checked(await changePlant({action:'plant',id:lavender,species:4,name:'Bình yên'}),200)
  time++
  checked(await changePlant({action:'plant',id:dandelion,species:5}),200)
  checked(await changePlant({action:'renamePlant',id:lavender,name:'Sớm mai'}),200)
  checked(await changePlant({action:'water',id:lavender}),200)
  const garden=(await call('GET','/guest/personal',student)).json().plants
  assert.deepEqual(garden.map(plant=>plant.id),[lavender,dandelion])
  assert.equal(garden[0].name,'Sớm mai')
  assert.equal(garden[0].growthStage,1)
  checked(await call('POST','/guest/personal',otherStudent,{action:'renamePlant',id:lavender,name:'Khác'}),404)
  const afterRemoval=checked(await changePlant({action:'removePlant',id:dandelion}),200).json()
  assert.deepEqual(afterRemoval.plants.map(plant=>plant.id),[lavender])
  checked(await call('GET','/admin/overview',teacher),403)
  checked(await call('GET','/guest/cases/'+caseId,otherStudent),404)
  checked(await call('POST','/guest/cases/'+caseId+'/messages',student,{key:randomUUID(),content:'Viết tiếp trong hộp thư.'}),204)

  const list=[]
  const fake={mailbox:'integration@example.test',send:async mail=>{list.push(mail)}}
  const run=async()=>{for(let i=0;i<15&&await deliverOne(db,fake,{origin,secret:'fictional-test-key-32-characters',now:clock()});i++){}}
  const initial=Date.parse('2026-03-01T02:00:00Z')
  time=initial+86400000-1
  await overdue(db,clock())
  assert.deepEqual((await db.query("SELECT reminder_hour FROM mail_outbox WHERE kind='overdue'")).rows,[])
  for(const hour of [24,48,72]) {
    time=initial+hour*3600000
    await Promise.all([overdue(db,clock()),overdue(db,clock())])
    await run()
  }
  const hours=(await db.query("SELECT reminder_hour FROM mail_outbox WHERE kind='overdue' ORDER BY reminder_hour")).rows.map(i=>i.reminder_hour)
  assert.deepEqual(hours,[24,48,72])
  assert.equal(list.filter(m=>m.title.includes('quá')).length,3)
  time=initial+96*3600000
  await overdue(db,clock())
  assert.equal((await db.query("SELECT * FROM mail_outbox WHERE kind='overdue'")).rows.length,3)
  admin=await sign('admin');teacher=await sign('teacher')
  checked(await call('PUT','/admin/case-assignments/'+caseId,admin,{teacherId}),204)
  checked(await call('POST','/cases/'+caseId+'/messages',teacher,{key:randomUUID(),content:'Đã hồi âm trong Studio.'}),204)
  assert.equal(checked(await call('GET','/guest/cases/'+caseId,student),200).json().item.messages.at(-1).senderRole,'teacher')

  const startsAt=new Date(time+86400000).toISOString(),endsAt=new Date(time+86400000+1800000).toISOString()
  checked(await call('POST','/admin/slots',admin,{teacherId,startsAt,endsAt}),201)
  const slotId=(await call('GET','/guest/slots')).json().slots[0].id
  const privateNote='Ghi chú riêng của cuộc hẹn'
  const data={slotId,type:'Trực tiếp tại trường',note:privateNote,key:randomUUID()}
  const bookings=await Promise.all([call('POST','/guest/appointments',student,data),call('POST','/guest/appointments',otherStudent,{...data,key:randomUUID()})])
  assert.deepEqual(bookings.map(r=>r.statusCode).sort(),[200,409])
  const booking=bookings.find(r=>r.statusCode===200).json().id
  const bookingOwner=bookings[0].statusCode===200?student:otherStudent
  const nonOwner=bookingOwner===student?otherStudent:student
  assert.equal(checked(await call('GET','/guest/appointments',bookingOwner),200).json().appointments.some(item=>item.id===booking),true)
  assert.equal(checked(await call('GET','/guest/appointments',nonOwner),200).json().appointments.some(item=>item.id===booking),false)
  const week='?from=2026-03-02&to=2026-03-09'
  const adminSlots=suffix=>call('GET','/admin/slots'+week+suffix,admin)
  assert.equal(checked(await adminSlots('&teacherId='+teacherId),200).json().slots[0].state,'held')
  checked(await call('DELETE','/admin/slots/'+slotId,admin),409)
  checked(await call('GET','/admin/slots'+week,teacher),403)
  checked(await call('GET','/studio/appointments'+week,otherStudent),401)
  assert.equal(checked(await call('GET','/studio/appointments?pending=true',teacher),200).json().appointments[0].id,booking)
  assert.equal(checked(await call('GET','/studio/appointments'+week,teacher),200).json().appointments.length,1)
  assert.equal(checked(await call('GET','/studio/appointments?from=2026-03-09&to=2026-03-16',teacher),200).json().appointments.length,0)
  checked(await call('PATCH','/studio/appointments/'+booking,teacher,{status:'confirmed'}),204)
  const confirmed=(await call('GET','/studio/appointments',teacher)).json().appointments[0]
  assert.equal(confirmed.status,'confirmed')
  assert.equal(new Date(confirmed.startsAt).toISOString(),startsAt)
  assert.equal(new Date(confirmed.endsAt).toISOString(),endsAt)
  assert.equal(new Date(confirmed.holdUntil).toISOString(),startsAt)
  assert.equal(checked(await adminSlots(''),200).json().slots[0].state,'booked')
  const appointmentMail=[]
  const reminderMailer={
    sent:async id=>appointmentMail.some(mail=>mail.id===id),
    send:async mail=>{appointmentMail.push(mail);throw new Error('delivery response lost')},
  }
  const remind=(date=clock())=>deliverAppointmentReminder(db,reminderMailer,{origin,now:date})
  assert.equal(await remind(new Date(time-1)),false)
  assert.equal(await remind(),true)
  assert.equal(await remind(),false)
  assert.equal(await remind(new Date(time+60000)),true)
  assert.equal(appointmentMail.length,1)
  assert.equal(appointmentMail[0].to,'office@example.test')
  assert.match(appointmentMail[0].body,/\/teacher\/appointments/)
  assert.equal(appointmentMail[0].body.includes(privateNote),false)
  assert.equal(checked(await call('GET','/admin/appointment-reminders',admin),200).json().reminders[0].result,'sent')

  async function additionalBooking(hours) {
    const start=new Date(time+hours*3600000)
    checked(await call('POST','/admin/slots',admin,{teacherId,startsAt:start.toISOString(),endsAt:new Date(+start+1800000).toISOString()}),201)
    const slot=checked(await call('GET','/guest/slots'),200).json().slots.find(item=>+new Date(item.startsAt)===+start)
    return checked(await call('POST','/guest/appointments',student,{...data,slotId:slot.id,key:randomUUID()}),200).json().id
  }
  const canceled=await additionalBooking(4)
  checked(await call('PATCH','/studio/appointments/'+canceled,teacher,{status:'confirmed'}),204)
  checked(await call('PATCH','/guest/appointments/'+canceled,student,{}),204)
  assert.equal(await remind(),false)
  const expired=await additionalBooking(3)
  const lateConfirmation=await additionalBooking(2)
  checked(await call('PATCH','/studio/appointments/'+lateConfirmation,teacher,{status:'confirmed'}),204)
  const successfulMailer={...reminderMailer,send:async mail=>{appointmentMail.push(mail)}}
  assert.equal(await deliverAppointmentReminder(db,successfulMailer,{origin,now:clock()}),true)
  assert.equal(appointmentMail.at(-1).id,'appointment-'+lateConfirmation)
  await expireHolds(db,new Date(time+3*3600000))
  const byId=async id=>checked(await call('GET','/guest/appointments',student),200).json().appointments.find(item=>item.id===id)
  assert.equal((await byId(expired)).endReason,'expired')
  assert.equal((await byId(canceled)).endReason,'canceled')
  assert.equal(checked(await call('GET','/guest/appointments',otherStudent),200).json().appointments.some(item=>item.id===expired),false)
  const editor=await sign('editor')
  const page={kind:'page',slug:'about',content:{title:'Giới thiệu mẫu',description:'Nội dung thử nghiệm'}}
  const draft=checked(await call('POST','/admin/content',editor,page),201).json().id
  assert.equal((await call('GET','/content')).json().pages.about,undefined)
  checked(await call('POST','/admin/content/'+draft+'/publish',editor),204)
  assert.equal((await call('GET','/content')).json().pages.about.title,page.content.title)
  const positive=checked(await call('POST','/guest/cases',student,{jarId:'light',values:{to:'',message:'Câu chuyện hư cấu.',public:'true'},key:randomUUID()}),201).json().id
  assert.equal((await call('GET','/admin/moderation',editor)).json().items[0].submissionText,'Câu chuyện hư cấu.')
  assert.deepEqual((await call('GET','/content')).json().community,[])
  checked(await call('PUT','/admin/moderation/'+positive,editor,{status:'published',text:'Bản đã biên tập.'}),204)
  assert.equal((await call('GET','/content')).json().community[0].text,'Bản đã biên tập.')
  checked(await call('PUT','/admin/queue-routes/connection',admin,{teacherId}),204)
  const connection=checked(await call('POST','/guest/cases',student,{jarId:'support',values:{message:'Nội dung thử.',person:'Giáo viên tư vấn / tâm lý học đường',method:'Trực tiếp'},key:randomUUID()}),201).json().id
  assert.equal((await call('GET','/cases/'+connection,teacher)).json().item.queue,'connection')
  const delayed=checked(await call('POST','/guest/cases',student,{jarId:'talk',values:talk,key:randomUUID()}),201).json().id
  time+=73*3600000
  await overdue(db,clock())
  const caughtUp=(await db.query('SELECT reminder_hour FROM mail_outbox o JOIN cases c ON c.id=o.case_id WHERE c.code=$1 AND o.kind=$2',[delayed,'overdue'])).rows
  assert.deepEqual(caughtUp.map(r=>r.reminder_hour),[72])
})

