import Fastify from 'fastify'
import { z } from 'zod'
import { actorFor, expiredCookie, login, publicAccount, sessionHash } from './accounts.mjs'
import { caseDetail, createCase, listCases, pinCase, problem, readThrough, recordPostMood, sendMessage, statuses, unreadSummary, updateCase } from './cases.mjs'
import { guestActor, startGuest } from './guest.mjs'
import { listNotifications, markAllNotificationsRead, markNotificationRead, subscribeEvents } from './notifications.mjs'
import { getPreferences, listPushDevices, pushPublicConfig, revokePushSubscription, savePreferences, savePushSubscription, sendWebPushToSchoolTeachers, sendWebPushToUser } from './push.mjs'
import { registerOperations } from './operations.mjs'
import { registerIdentity, validateDisclosure } from './echo-identity.mjs'
import { echoFeatures } from './echo-features.mjs'
import { registerTeacherPresence } from './teacher-presence.mjs'
import { registerSupportToolkit } from './support-toolkit.mjs'
import { registerCoordination } from './coordination.mjs'
import { registerSupportResources } from './support-resources.mjs'
import { registerJourney } from './journey.mjs'
import { registerSmartQueue } from './smart-queue.mjs'
import { registerUrgentSupport } from './urgent-support.mjs'

const code = z.string().regex(/^LTV-\d{3,12}$/)
const idempotency = z.uuid()
const message = z.string().trim().min(1).max(1500)
const validStatus = z.enum(statuses)
function validate(schema,value) {
  const result=schema.safeParse(value)
  if (!result.success) throw problem(400,'Dữ liệu chưa hợp lệ. Vui lòng kiểm tra và thử lại.')
  return result.data
}

export function buildApp({db,origin,clock=()=>new Date(),env=process.env,gmailEnabled=false}) {
  const trustedProxies=env.TRUSTED_PROXY_CIDRS?.split(',').map(entry=>entry.trim()).filter(Boolean)
  const app=Fastify({logger:false,bodyLimit:32*1024,trustProxy:trustedProxies?.length?trustedProxies:false})
  const secure=origin.startsWith('https:')
  const features=echoFeatures(env)
  const guestSchool=env.GUEST_SCHOOL?.trim() || 'local-demo'
  const limits=new Map()
  function limit(key,max,ms) {
    const now=clock().getTime()
    if (limits.size>5000) for (const [k,v] of limits) if(v.end<=now) limits.delete(k)
    const entry=limits.get(key)??{count:0,end:0}
    if (entry.end<=now) { entry.count=0; entry.end=now+ms }
    if (entry.count>=max || (limits.size>=10000 && !limits.has(key))) throw problem(429,'Bạn hãy chờ một lúc rồi thử lại.')
    entry.count++
    limits.set(key,entry)
  }
  const devOrigins = new Set([origin, ...(env.NODE_ENV !== 'production' && !env.APP_ORIGIN ? ['http://localhost:5173'] : [])])
  app.addHook('onRequest',async (request,reply)=>{
    reply.header('Cache-Control','no-store').header('X-Content-Type-Options','nosniff')
    if (request.method!=='GET' && request.method!=='HEAD' && !devOrigins.has(request.headers.origin)) {
      return reply.code(403).send({message:'Yêu cầu cần được gửi từ trang ECHORICAL.'})
    }
  })
  app.setErrorHandler((error,request,reply)=>{
    const status=Number(error.statusCode)
    if (status>=400 && status<500) return reply.code(status).send({message: status===400 && error.code ? 'Yêu cầu không hợp lệ.' : error.message})
    console.error('API error', request.routeOptions.url, error.code??error.name)
    return reply.code(500).send({message:'Dịch vụ chưa xử lý được yêu cầu. Vui lòng thử lại.'})
  })
  async function requireActor(request,role) {
    const actor=await actorFor(db,request,clock())
    if (!actor) throw problem(401,'Bạn cần đăng nhập để sử dụng chức năng này.')
    if (role && actor.role!==role) throw problem(403,'Tài khoản này không có quyền thực hiện thao tác.')
    return actor
  }
  const coordination=registerCoordination(app,{db,env,clock,requireActor,limit,validate,features})
  const urgent=registerUrgentSupport(app,{db,env,clock,guestActor,guestFor,requireActor,limit,validate,features,coordination})
  registerJourney(app,{db,clock,guestActor,guestFor,requireActor,limit,validate,features})
  registerSmartQueue(app,{db,env,clock,requireActor,limit,validate,features,coordination})
  const outsideSupport=registerTeacherPresence(app,{db,env,clock,guestSchool,requireActor,limit,validate,features})
  app.get('/api/v1/health',async()=>{await db.query('SELECT 1');return {ok:true}})
  app.get('/api/v1/features',async()=>({...features,urgentSupport:urgent.enabled}))
  app.get('/api/v1/guest/support-reminders',async r=>{
    if (!features.backgroundSupport) throw problem(404,'Tính năng này chưa mở.')
    const actor=await guestActor(db,r,clock())
    const entry=actor && (await db.query('SELECT enabled FROM support_reminder_preferences WHERE owner_id=$1',[actor.id])).rows[0]
    return {enabled:entry?.enabled??false}
  })
  app.put('/api/v1/guest/support-reminders',async(r,reply)=>{
    if (!features.backgroundSupport) throw problem(404,'Tính năng này chưa mở.')
    const actor=await guestFor(r)
    limit('support-reminders:'+actor.id,20,60000)
    const {enabled}=validate(z.object({enabled:z.boolean()}).strict(),r.body)
    await db.query(`INSERT INTO support_reminder_preferences(owner_id,enabled,updated_at) VALUES ($1,$2,$3)
      ON CONFLICT(owner_id) DO UPDATE SET enabled=EXCLUDED.enabled,updated_at=EXCLUDED.updated_at
      WHERE support_reminder_preferences.enabled IS DISTINCT FROM EXCLUDED.enabled`,[actor.id,enabled,clock()])
    return reply.code(204).send()
  })
  app.get('/api/v1/integrations',async r=>{
    await requireActor(r,'teacher')
    return {gmailEnabled}
  })
  app.get('/api/v1/session',async r=>({user:publicAccount(await actorFor(db,r,clock()))}))
  app.post('/api/v1/session',async (r,reply)=>{
    limit('login:'+r.ip,12,10*60000)
    const {email,password}=validate(z.object({email:z.email().max(254),password:z.string().min(1).max(192)}).strict(),r.body)
    const result=await login(db,email,password,clock(),secure)
    if (!result) throw problem(401,'Email hoặc mật khẩu chưa đúng.')
    const prior=sessionHash(r)
    if (prior) await db.query('DELETE FROM sessions WHERE token_hash=$1',[prior])
    return reply.header('Set-Cookie',result.cookie).send({user:publicAccount(result.account)})
  })
  app.delete('/api/v1/session',async (r,reply)=>{
    const {endpoint}=validate(z.object({endpoint:z.url().max(1000).optional()}).strict(),r.body??{})
    await db.transaction(async q=>{
      const {rows:[session]}=await q('DELETE FROM sessions WHERE token_hash=$1 RETURNING account_id',[sessionHash(r)])
      if (session&&endpoint) await q(`UPDATE push_subscriptions SET is_active=false,revoked_at=$3,updated_at=$3
        WHERE user_id=$1 AND endpoint=$2 AND is_active`,[session.account_id,endpoint,clock()])
    })
    return reply.header('Set-Cookie',expiredCookie(secure)).code(204).send()
  })
  app.post('/api/v1/guest/session',async (r,reply)=>{
    if (!await guestActor(db,r,clock())) {
      limit('guest:'+r.ip,240,3600000)
      reply.header('Set-Cookie',await startGuest(db,guestSchool,clock(),secure))
    }
    return reply.code(204).send()
  })
  function pagination(r) {
    return validate(z.object({limit:z.coerce.number().int().min(1).max(100).optional(),offset:z.coerce.number().int().min(0).max(100000).optional()}),r.query)
  }
  app.get('/api/v1/guest/cases',async r=>{
    const actor=await guestActor(db,r,clock())
    return {cases:actor?await listCases(db,actor,pagination(r)):[]}
  })
  async function guestFor(r,missing=false) {
    const actor=await guestActor(db,r,clock())
    if (!actor) throw problem(missing?404:401,missing?'Không tìm thấy hồ sơ trên trình duyệt này.':'Phiên khách đã hết hạn. Hãy thử gửi lại từ trình duyệt này.')
    return actor
  }
  app.get('/api/v1/cases',async r=>({cases:await listCases(db,await requireActor(r),pagination(r),clock())}))
  async function submitCase(r,reply,actor) {
    limit('create:'+actor.id,35,3600000)
    const body=validate(z.object({jarId:z.string().max(30),values:z.record(z.string().max(40),z.string().max(2000)),key:idempotency,
      privacy:z.unknown().optional()}).strict(),r.body)
    if (body.privacy!==undefined && !features.privacyLevels) throw problem(409,'Tùy chọn chia sẻ chưa mở.')
    const privacy=body.privacy===undefined?undefined:validateDisclosure(validate,body.privacy)
    const offline=await outsideSupport(actor.school)
    const {code:id,created}=await createCase(db,actor,body.jarId,body.values,body.key,clock(),
      {privacy,offline,journey:features.journey,background:features.backgroundSupport})
    if (body.jarId==='talk' || body.jarId==='support') await coordination.screen(actor,id,{key:body.key})
    if (created && !features.backgroundSupport && (body.jarId==='talk' || body.jarId==='support')) {
      void (async () => {
        const {rows:[c]}=await db.query('SELECT school,teacher_id FROM cases WHERE code=$1',[id])
        if (c) await sendWebPushToSchoolTeachers(db, env, c.school, c.teacher_id, {
          title: 'ECHORICAL Studio',
          body: 'Bạn có một thư mới cần tiếp nhận.',
          url: `/teacher/cases/${id}`,
          tag: `case:${id}`,
        }, clock())
      })().catch(() => {})
    }
    return reply.code(201).send({id})
  }
  app.post('/api/v1/cases',async (r,reply)=>submitCase(r,reply,await requireActor(r,'student')))
  app.post('/api/v1/guest/cases',async (r,reply)=>submitCase(r,reply,await guestFor(r)))
  app.get('/api/v1/guest/cases/:id',async r=>({item:await caseDetail(db,await guestFor(r,true),validate(code,r.params.id))}))
  app.get('/api/v1/cases/:id',async r=>({item:await caseDetail(db,await requireActor(r),validate(code,r.params.id))}))
  app.patch('/api/v1/cases/:id',async(r,reply)=>{
    const actor=await requireActor(r,'teacher')
    const body=validate(z.object({status:validStatus.optional(),note:z.string().trim().max(1200).optional()}).strict()
      .refine(value=>value.status!==undefined||value.note!==undefined),r.body)
    await updateCase(db,actor,validate(code,r.params.id),body,clock())
    if (body.status==='accepted') await coordination.afterClaim(actor,r.params.id)
    return reply.code(204).send()
  })
  async function postMessage(r,reply,actor) {
    if (!['student','teacher'].includes(actor.role)) throw problem(403,'Tài khoản này không thể gửi hồi âm.')
    limit('send:'+actor.id,100,3600000)
    const id=validate(code,r.params.id)
    const body=validate(z.object({status:validStatus.optional(),content:message,key:idempotency}).strict(),r.body)
    const offline=actor.role==='student' && await outsideSupport(actor.school)
    const posted=await db.transaction(q=>sendMessage(q,actor,id,{
      ...body,source:actor.role==='teacher'?'studio':'inbox',offline,background:features.backgroundSupport,
    },clock()))
    await coordination.screen(actor,id,body)
    if (posted && !features.backgroundSupport) void (async () => {
      const {rows:[c]}=await db.query('SELECT owner_id,school,teacher_id FROM cases WHERE code=$1',[id])
      if (!c) return
      if (actor.role==='teacher') {
        await sendWebPushToUser(db, env, c.owner_id, {
          title: 'ECHORICAL',
          body: 'Bạn có một lời hồi âm mới.',
          url: `/inbox/${id}`,
          tag: `reply:${id}`,
        }, { now: clock() })
      } else {
        await sendWebPushToSchoolTeachers(db, env, c.school, c.teacher_id, {
          title: 'ECHORICAL Studio',
          body: 'Bạn có một lời hồi âm mới từ học sinh.',
          url: `/teacher/cases/${id}`,
          tag: `student-reply:${id}`,
        }, clock())
      }
    })().catch(() => {})
    return reply.code(204).send()
  }
  app.post('/api/v1/cases/:id/messages',async (r,reply)=>postMessage(r,reply,await requireActor(r)))
  app.post('/api/v1/guest/cases/:id/messages',async (r,reply)=>postMessage(r,reply,await guestFor(r,true)))
  async function markRead(r,reply,actor) {
    const {messageId}=validate(z.object({messageId:z.uuid()}).strict(),r.body)
    await readThrough(db,actor,validate(code,r.params.id),messageId,clock())
    return reply.code(204).send()
  }
  app.post('/api/v1/cases/:id/read',async (r,reply)=>markRead(r,reply,await requireActor(r)))
  app.post('/api/v1/guest/cases/:id/read',async (r,reply)=>markRead(r,reply,await guestFor(r,true)))
  const validMood=z.enum(['Rất buồn','Không ổn','Bình thường','Khá tốt','Rất vui'])
  async function savePostMood(r,reply,actor) {
    const body=validate(z.object({mood:validMood,note:z.string().trim().max(280).optional()}).strict(),r.body)
    const postMood=await recordPostMood(db,actor,validate(code,r.params.id),body,clock())
    return reply.send({postMood})
  }
  app.post('/api/v1/cases/:id/post-mood',async (r,reply)=>savePostMood(r,reply,await requireActor(r,'student')))
  app.post('/api/v1/guest/cases/:id/post-mood',async (r,reply)=>savePostMood(r,reply,await guestFor(r,true)))
  app.post('/api/v1/cases/:id/pin',async(r,reply)=>{
    await pinCase(db,await requireActor(r,'teacher'),validate(code,r.params.id),true,clock())
    return reply.code(204).send()
  })
  app.delete('/api/v1/cases/:id/pin',async(r,reply)=>{
    await pinCase(db,await requireActor(r,'teacher'),validate(code,r.params.id),false,clock())
    return reply.code(204).send()
  })
  app.get('/api/v1/unread-summary',async r=>unreadSummary(db,await requireActor(r)))
  app.get('/api/v1/guest/unread-summary',async r=>unreadSummary(db,await guestActor(db,r,clock())))
  const prefSchema=z.object({
    tabBadge:z.boolean(),
    faviconBadge:z.boolean(),
    inAppToast:z.boolean(),
    webPush:z.boolean(),
    sound:z.boolean(),
    quietStart:z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
    quietEnd:z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  }).strict()
  app.get('/api/v1/notification-preferences',async r=>getPreferences(db,(await requireActor(r)).id))
  app.get('/api/v1/guest/notification-preferences',async r=>{
    const actor=await guestActor(db,r,clock())
    return actor?getPreferences(db,actor.id):getPreferences(db,'00000000-0000-0000-0000-000000000000')
  })
  app.put('/api/v1/notification-preferences',async r=>savePreferences(db,(await requireActor(r)).id,validate(prefSchema,r.body),clock()))
  app.put('/api/v1/guest/notification-preferences',async r=>savePreferences(db,(await guestFor(r)).id,validate(prefSchema,r.body),clock()))
  const subSchema=z.object({
    endpoint:z.url().max(1000),
    p256dh:z.string().min(16).max(300),
    auth:z.string().min(8).max(150),
    deviceLabel:z.string().trim().max(80).optional(),
  }).strict()
  app.get('/api/v1/push/config',async()=>pushPublicConfig(env))
  app.get('/api/v1/push/devices',async r=>({devices:await listPushDevices(db,(await requireActor(r)).id)}))
  app.get('/api/v1/guest/push/devices',async r=>{
    const actor=await guestActor(db,r,clock())
    return {devices:actor?await listPushDevices(db,actor.id):[]}
  })
  app.post('/api/v1/push/subscribe',async(r,reply)=>{
    await savePushSubscription(db,(await requireActor(r)).id,validate(subSchema,r.body),clock())
    return reply.code(204).send()
  })
  app.post('/api/v1/guest/push/subscribe',async(r,reply)=>{
    await savePushSubscription(db,(await guestFor(r)).id,validate(subSchema,r.body),clock())
    return reply.code(204).send()
  })
  app.post('/api/v1/push/unsubscribe',async(r,reply)=>{
    const {endpoint}=validate(z.object({endpoint:z.url().max(1000)}).strict(),r.body)
    await revokePushSubscription(db,(await requireActor(r)).id,endpoint,clock())
    return reply.code(204).send()
  })
  app.post('/api/v1/guest/push/unsubscribe',async(r,reply)=>{
    const actor=await guestActor(db,r,clock())
    if(actor) {
      const {endpoint}=validate(z.object({endpoint:z.url().max(1000)}).strict(),r.body)
      await revokePushSubscription(db,actor.id,endpoint,clock())
    }
    return reply.code(204).send()
  })
  async function handleTestPush(r,actor) {
    limit('push-test:'+actor.id,6,60000)
    return sendWebPushToUser(db,env,actor.id,{
      title:actor.role==='teacher'?'ECHORICAL Studio':'ECHORICAL',
      body:'[Thử nghiệm] Thông báo trình duyệt đang hoạt động.',
      url:actor.role==='teacher'?'/teacher/messages':'/inbox',
      tag:'test:'+actor.id,
    },{now:clock(),ignoreQuietHours:true})
  }
  app.post('/api/v1/push/test',async r=>handleTestPush(r,await requireActor(r)))
  app.post('/api/v1/guest/push/test',async r=>handleTestPush(r,await guestFor(r)))
  app.get('/api/v1/notifications',async r=>{
    const actor=await requireActor(r)
    return listNotifications(db,actor,{unreadOnly:r.query?.unread==='true'})
  })
  app.get('/api/v1/guest/notifications',async r=>listNotifications(db,await guestActor(db,r,clock()),{unreadOnly:r.query?.unread==='true'}))
  app.patch('/api/v1/notifications/:id/read',async(r,reply)=>{
    const actor=await requireActor(r)
    if(!await markNotificationRead(db,actor,validate(idempotency,r.params.id),clock())) throw problem(404,'Không tìm thấy thông báo.')
    return reply.code(204).send()
  })
  app.patch('/api/v1/guest/notifications/:id/read',async(r,reply)=>{
    const actor=await guestFor(r,true)
    if(!await markNotificationRead(db,actor,validate(idempotency,r.params.id),clock())) throw problem(404,'Không tìm thấy thông báo.')
    return reply.code(204).send()
  })
  app.post('/api/v1/notifications/read-all',async(r,reply)=>{
    await markAllNotificationsRead(db,await requireActor(r),clock())
    return reply.code(204).send()
  })
  app.post('/api/v1/guest/notifications/read-all',async(r,reply)=>{
    await markAllNotificationsRead(db,await guestFor(r,true),clock())
    return reply.code(204).send()
  })
  async function events(r,reply,guest) {
    const resolveActor=guest?guestActor:actorFor
    const actor=await resolveActor(db,r,clock())
    if(!actor) throw problem(401,'Phiên chưa đăng nhập.')
    reply.hijack()
    reply.raw.writeHead(200,{
      'Content-Type':'text/event-stream; charset=utf-8',
      'Cache-Control':'no-store',
      'Connection':'keep-alive',
    })
    reply.raw.write(': connected\n\n')
    const unsubscribe=subscribeEvents(async event=>{
      const allowed=event.userId===actor.id || (actor.role==='teacher' && event.school===actor.school && (!event.teacherId || event.teacherId===actor.id))
      if(!allowed || reply.raw.destroyed) return
      try {
        const current=await resolveActor(db,r,clock())
        if (current?.id!==actor.id || current.role!==actor.role || current.school!==actor.school) return reply.raw.end()
        if (!reply.raw.destroyed && !reply.raw.writableEnded) {
          reply.raw.write('data: '+JSON.stringify({kind:event.kind,caseCode:event.caseCode??null})+'\n\n')
        }
      } catch { reply.raw.end() }
    })
    const heartbeat=setInterval(()=>{reply.raw.write(': ping\n\n')},25000)
    reply.raw.on('close',()=>{clearInterval(heartbeat);unsubscribe()})
  }
  app.get('/api/v1/events',(r,reply)=>events(r,reply,r.query?.as==='guest'))
  app.get('/api/v1/guest/events',(r,reply)=>events(r,reply,true))
  registerIdentity(app,{db,clock,secure,guestFor,limit,validate,features})
  registerSupportToolkit(app,{db,clock,requireActor,guestFor,limit,validate,features})
  registerSupportResources(app,{db,clock,guestSchool,requireActor,limit,validate,features})
  registerOperations(app,{db,clock,guestFor,guestActor,requireActor,validate,guestSchool,gmailEnabled,appointmentMailEnabled:env.APPOINTMENT_MAIL_ENABLED==='1',appointmentsEnabled:env.APPOINTMENTS_ENABLED!=='0'})
  return app
}
