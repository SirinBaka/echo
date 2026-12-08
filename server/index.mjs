import { openDatabase } from './db.mjs'
import { buildApp } from './app.mjs'
import { configuredMail, startWorker } from './worker.mjs'

const env=process.env
const origin=new URL(env.APP_ORIGIN??'http://localhost:5174').origin
if (env.NODE_ENV==='production' && (!env.DATABASE_URL || !origin.startsWith('https:') || !env.GUEST_SCHOOL?.trim())) {
  throw new Error('Production requires PostgreSQL, an HTTPS APP_ORIGIN and GUEST_SCHOOL.')
}
const workerOnly=process.argv.includes('--worker-only')
if(workerOnly && !env.DATABASE_URL) throw new Error('A separate worker requires shared PostgreSQL.')
const gmail=configuredMail(env)
const db=await openDatabase({url:env.DATABASE_URL,localPath:env.LOCAL_DB_PATH??'.echorical-db'})
const app=workerOnly?null:buildApp({db,origin,env,gmailEnabled:Boolean(gmail)})
try {
  if(app) {
    await app.listen({host:env.API_HOST??'127.0.0.1',port:Number(env.API_PORT??8787)})
    console.log('ECHORICAL API ready at',app.server.address().port)
  }
} catch(error) {
  await db.close()
  throw error
}
const stopWorker=workerOnly||env.RUN_WORKER!=='0'?startWorker({db,gmail,origin,secret:env.MAIL_REPLY_SECRET,
  gmailReplyEnabled:env.GMAIL_REPLY_ENABLED==='1',appointmentMailEnabled:env.APPOINTMENT_MAIL_ENABLED==='1'}):undefined
if(workerOnly) console.log('ECHORICAL worker ready')
for(const signal of ['SIGINT','SIGTERM']) process.once(signal,async()=>{
  await app?.close()
  await stopWorker?.()
  await db.close()
})
