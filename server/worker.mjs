import { overdue } from './cases.mjs'
import { createGmail, deliverOne, ingest } from './mail.mjs'
import { expireHolds } from './operations.mjs'
import { deliverAppointmentReminder, deliverAppointmentRequest, notifyAppointmentReminders } from './appointment-mail.mjs'
import { localDate, rollAvailability } from './appointment-availability.mjs'
import { deliverSupportPush, scheduleSupportReminders } from './support-background.mjs'
import { echoFeatures } from './echo-features.mjs'

export function configuredMail(env) {
  const gmail=createGmail(env)
  if(gmail && env.GMAIL_REPLY_ENABLED==='1' && (env.MAIL_REPLY_SECRET?.length??0)<32) {
    throw new Error('MAIL_REPLY_SECRET requires at least 32 characters.')
  }
  return gmail
}

export function startWorker({db,gmail,origin,secret,gmailReplyEnabled=false,appointmentMailEnabled=false,env=process.env}) {
  let working=null
  let materializedDate=''
  async function work() {
    if (gmail && gmailReplyEnabled) {
      try {
        for await (const delivery of gmail.received(Date.now()-15*86400000)) {
          try { await ingest(db,gmail,delivery) }
          catch { console.error('Gmail reply sync pending retry') }
        }
      } catch { console.error('Gmail inbox sync unavailable') }
    }
    const now=new Date()
    if(materializedDate!==localDate(now)) {
      await rollAvailability(db,now)
      materializedDate=localDate(now)
    }
    await overdue(db,now)
    await expireHolds(db,now)
    await notifyAppointmentReminders(db,process.env,now)
    await scheduleSupportReminders(db,env,now)
    for(let n=0;n<20 && await deliverSupportPush(db,env,now);n++) { /* bounded drain */ }
    await db.query('DELETE FROM sessions WHERE expires_at<=NOW()')
    if(gmail) for(let n=0;n<20 && await deliverOne(db,gmail,{
      origin,secret,replyEnabled:gmailReplyEnabled,urgentEnabled:echoFeatures(env).urgentSupport,
    });n++) { /* bounded drain */ }
    if(gmail&&appointmentMailEnabled) {
      for(let n=0;n<20 && await deliverAppointmentReminder(db,gmail,{origin});n++) { /* bounded drain */ }
      for(let n=0;n<20 && await deliverAppointmentRequest(db,gmail,{origin});n++) { /* bounded drain */ }
    }
  }
  function tick() {
    if(working) return
    working=work().catch(()=>console.error('Consultation worker pending retry')).finally(()=>{working=null})
  }
  const interval=setInterval(tick,30000)
  tick()
  return async ()=>{
    clearInterval(interval)
    await working
  }
}
