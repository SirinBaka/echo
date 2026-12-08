import { z } from 'zod'
import { problem } from './http-error.mjs'

const statuses = ['available','busy','away','offline','do_not_disturb']
const hour = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
const windows = z.array(z.object({start:hour,end:hour}).strict()).max(6).refine(items =>
  items.every(({start,end},index)=>start<end && (index===0 || items[index-1].end<=start)))
const scheduleInput = z.object({
  weekly:z.array(windows).length(7),
  exceptions:z.array(z.object({date:z.iso.date(),windows}).strict()).max(45)
    .refine(items=>new Set(items.map(item=>item.date)).size===items.length),
}).strict()
const statusInput=z.object({status:z.enum(statuses)}).strict()
const zoneOffset = 7 * 3600000
const heartbeatLifetime = 90000
const emptySchedule = {weekly:[[],[],[],[],[],[],[]],exceptions:[]}

export function availability(row,now) {
  if (!row) return {status:'offline',nextAt:null}
  const schedule=row.schedule?.weekly ? row.schedule : emptySchedule
  const local=new Date(+now+zoneOffset)
  const day=local.toISOString().slice(0,10)
  const at=local.toISOString().slice(11,16)
  function windowsFor(date) {
    const key=date.toISOString().slice(0,10)
    return schedule.exceptions.find(entry=>entry.date===key)?.windows ?? schedule.weekly[date.getUTCDay()]
  }
  const todayWindows=windowsFor(local)
  const inside=todayWindows.some(({start,end})=>start<=at && at<end)
  const scheduled=schedule.exceptions.length>0 || schedule.weekly.some(list=>list.length)
  let nextAt=null
  for (let offset=0;offset<=53 && !nextAt;offset++) {
    const date=new Date(+local+offset*86400000)
    const upcoming=windowsFor(date).find(({start})=>offset>0 || start>at)
    if (upcoming) nextAt=new Date(date.toISOString().slice(0,10)+'T'+upcoming.start+':00+07:00').toISOString()
  }
  const fresh=row.heartbeat_at && +now-new Date(row.heartbeat_at).getTime()<heartbeatLifetime
  const status=row.status==='do_not_disturb' ? row.status : !fresh || (scheduled && !inside) ? 'offline' : row.status
  return {status,nextAt}
}

export function registerTeacherPresence(app,{db,env,clock,guestSchool,requireActor,limit,validate,features}) {
  const publicTeacher=env.TEACHER_PRESENCE_EMAIL?.trim().toLowerCase()
  function requireEnabled() {
    if (!features.teacherPresence) throw problem(404,'Tính năng này chưa mở.')
  }
  async function read(id) {
    return (await db.query('SELECT * FROM teacher_presence WHERE teacher_id=$1',[id])).rows[0]
  }
  async function publicStatus(school) {
    if (!features.teacherPresence || !publicTeacher) return {configured:false,status:'offline',nextAt:null}
    const {rows:[teacher]}=await db.query("SELECT id FROM accounts WHERE email=$1 AND school=$2 AND active AND role='teacher'",[publicTeacher,school])
    return {configured:Boolean(teacher),...availability(teacher && await read(teacher.id),clock())}
  }
  app.get('/api/v1/teacher-presence',async()=>{
    requireEnabled()
    return publicStatus(guestSchool)
  })
  const teacherFor=async r=>{
    requireEnabled()
    return requireActor(r,'teacher')
  }
  app.get('/api/v1/teacher/presence',async r=>{
    const teacher=await teacherFor(r)
    const row=await read(teacher.id)
    return {...availability(row,clock()),manual:row?.status??'offline',schedule:row?.schedule?.weekly ? row.schedule : emptySchedule}
  })
  app.put('/api/v1/teacher/presence',async(r,reply)=>{
    const teacher=await teacherFor(r)
    limit('presence-status:'+teacher.id,30,60000)
    const {status}=validate(statusInput,r.body)
    const now=clock()
    await db.query(`INSERT INTO teacher_presence(teacher_id,status,heartbeat_at,updated_at) VALUES ($1,$2,$3,$4)
      ON CONFLICT(teacher_id) DO UPDATE SET status=EXCLUDED.status,heartbeat_at=EXCLUDED.heartbeat_at,updated_at=EXCLUDED.updated_at`,
      [teacher.id,status,status==='offline'?null:now,now])
    return reply.code(204).send()
  })
  app.post('/api/v1/teacher/presence/heartbeat',async(r,reply)=>{
    const teacher=await teacherFor(r)
    limit('presence-heartbeat:'+teacher.id,20,60000)
    await db.query("UPDATE teacher_presence SET heartbeat_at=$2 WHERE teacher_id=$1 AND status IN ('available','busy','away') AND heartbeat_at>$3",
      [teacher.id,clock(),new Date(+clock()-heartbeatLifetime)])
    return reply.code(204).send()
  })
  app.put('/api/v1/teacher/presence/schedule',async(r,reply)=>{
    const teacher=await teacherFor(r)
    limit('presence-schedule:'+teacher.id,30,60000)
    const schedule=validate(scheduleInput,r.body)
    await db.query(`INSERT INTO teacher_presence(teacher_id,status,schedule,updated_at) VALUES ($1,'offline',$2,$3)
      ON CONFLICT(teacher_id) DO UPDATE SET schedule=EXCLUDED.schedule,updated_at=EXCLUDED.updated_at`,[teacher.id,JSON.stringify(schedule),clock()])
    return reply.code(204).send()
  })
  return async school=>{
    const status=await publicStatus(school)
    return status.configured && status.status!=='available'
  }
}
