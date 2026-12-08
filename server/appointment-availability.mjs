import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { problem } from './http-error.mjs'

export const dayMs=86400000
export const minute=60000
export const localDate=value=>new Date(+new Date(value)+7*3600000).toISOString().slice(0,10)
export const midnight=value=>new Date(value+'T00:00:00+07:00')
const clockTime=z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
const segment=z.object({weekday:z.number().int().min(0).max(6),start:clockTime,end:clockTime}).refine(x=>x.start<x.end)
const exception=z.object({start:z.iso.datetime({offset:true}),end:z.iso.datetime({offset:true}),kind:z.enum(['block','open','replace'])}).refine(x=>Date.parse(x.start)<Date.parse(x.end)&&Date.parse(x.end)-Date.parse(x.start)<=31*dayMs)
export const formats=['Trực tiếp tại trường','Trao đổi trực tuyến']
export const settingsSchema=z.object({
  enabled:z.boolean(),duration:z.union([15,20,30,45,60].map(n=>z.literal(n))),buffer:z.union([0,5,10,15,20].map(n=>z.literal(n))),
  window:z.number().int().min(1).max(60),notice:z.number().int().min(0).max(10080),daily:z.number().int().min(0).max(96),
  cancelNotice:z.number().int().min(0).max(10080).default(0),
  inPerson:z.boolean(),online:z.boolean(),location:z.string().trim().max(200),
  reminders:z.array(z.union([z.literal(1440),z.literal(60),z.literal(10)])).max(3).default([1440]),
  weekly:z.array(segment).max(56),exceptions:z.array(exception).max(80),
}).refine(config=>!config.enabled||config.inPerson||config.online)
export const defaults={enabled:false,duration:30,buffer:0,window:30,notice:0,cancelNotice:0,daily:0,inPerson:true,online:false,location:'',reminders:[1440],weekly:[],exceptions:[]}
export const one=result=>result.rows[0]

export async function calendarSettings(q,teacherId) {
  return one(await q('SELECT configuration FROM appointment_settings WHERE teacher_id=$1',[teacherId]))?.configuration
}
export function schedulePreview(config,now,from=now,to=new Date(+midnight(localDate(now))+config.window*dayMs)) {
  if(!config.enabled)return []
  const slots=new Map()
  const low=Math.max(+from,+now+config.notice*minute)
  const high=Math.min(+to,+midnight(localDate(now))+config.window*dayMs)
  for(let day=+midnight(localDate(new Date(Math.max(+from,+now))));day<high;day+=dayMs) {
    const date=localDate(new Date(day))
    const weekday=new Date(date+'T12:00:00Z').getUTCDay()
    const exceptions=config.exceptions.filter(x=>Date.parse(x.start)<day+dayMs&&Date.parse(x.end)>day)
    const periods=exceptions.some(x=>x.kind==='replace')?[]:config.weekly.filter(x=>x.weekday===weekday)
      .map(x=>[Date.parse(date+'T'+x.start+':00+07:00'),Date.parse(date+'T'+x.end+':00+07:00')])
    for(const x of exceptions.filter(x=>x.kind!=='block'))periods.push([Math.max(day,Date.parse(x.start)),Math.min(day+dayMs,Date.parse(x.end))])
    for(const [start,end] of periods) {
      for(let at=start;at+config.duration*minute<=end;at+=(config.duration+config.buffer)*minute) {
        const ends=at+config.duration*minute
        if(at<low||at>=high||exceptions.some(x=>x.kind==='block'&&Date.parse(x.start)<ends&&Date.parse(x.end)>at))continue
        slots.set(at,[at,ends])
      }
    }
  }
  const result=[]
  for(const slot of [...slots.values()].sort((a,b)=>a[0]-b[0])){
    if(!result.length||result.at(-1)[1]+config.buffer*minute<=slot[0])result.push(slot)
  }
  return result
}

export async function materializeSchedule(q,teacher,config,now,replace=false) {
  const existing=(await q("SELECT s.id,s.starts_at,s.ends_at,s.generated,s.enabled, EXISTS(SELECT 1 FROM appointments a WHERE a.slot_id=s.id) AS used, EXISTS(SELECT 1 FROM appointments a WHERE a.slot_id=s.id AND (a.status IN ('confirmed','in_progress') OR (a.status='pending' AND a.hold_until>$2))) AS occupied FROM slots s WHERE s.teacher_id=$1 AND s.starts_at>$2",[teacher.id,now])).rows
  const sameStart=new Map(existing.map(slot=>[+new Date(slot.starts_at),slot]))
  const preview=schedulePreview(config,now)
  const wanted=new Map(preview)
  const conflicts=existing.filter(s=>s.generated&&s.occupied&&wanted.get(+new Date(s.starts_at))!==+new Date(s.ends_at))
  if(replace) await q("UPDATE slots SET enabled=false WHERE teacher_id=$1 AND generated AND starts_at>$2",[teacher.id,now])
  const inserts=[]
  for(const [start,end] of preview) {
    const prior=sameStart.get(start)
    if(existing.some(s=>!s.generated&&s.enabled&&+new Date(s.starts_at)<end&&+new Date(s.ends_at)>start))continue
    if(prior&&(!prior.generated||(prior.used&&+new Date(prior.ends_at)!==end)))continue
    if(!replace&&prior)continue
    inserts.push({id:randomUUID(),start:new Date(start),end:new Date(end)})
  }
  if(inserts.length)await q("INSERT INTO slots(id,school,teacher_id,starts_at,ends_at,generated) SELECT item.id,$1,$2,item.start,item.\"end\",true FROM jsonb_to_recordset($3) item(id uuid,start timestamptz,\"end\" timestamptz) ON CONFLICT(teacher_id,starts_at) DO UPDATE SET ends_at=EXCLUDED.ends_at,enabled=true WHERE slots.generated",
    [teacher.school,teacher.id,JSON.stringify(inserts)])
  return {conflicts:conflicts.map(s=>({startsAt:s.starts_at,endsAt:s.ends_at}))}
}
export async function rollAvailability(db,now) {
  const {rows}=await db.query("SELECT a.id,a.school FROM appointment_settings s JOIN accounts a ON a.id=s.teacher_id WHERE a.active AND s.configuration->>'enabled'='true'")
  for(const teacher of rows)await db.transaction(async q=>{
    await q('SELECT id FROM accounts WHERE id=$1 FOR UPDATE',[teacher.id])
    await materializeSchedule(q,teacher,await calendarSettings(q,teacher.id),now)
  })
}

export async function assertBookable(q,slot,now,type,excluding=null) {
  const config=await calendarSettings(q,slot.teacher_id)
  if(config&&(!config.enabled||
    (type===formats[0]&&!config.inPerson)||(type===formats[1]&&!config.online)||
    +new Date(slot.starts_at)<+now+config.notice*minute||
    +new Date(slot.starts_at)>=+midnight(localDate(now))+config.window*dayMs))throw problem(409,'Khung giờ hoặc hình thức này đã đóng.')
  const active="(a.status IN ('confirmed','in_progress') OR (a.status='pending' AND a.hold_until>$4))"
  const windowStart=new Date(+new Date(slot.starts_at)-(config?.buffer??0)*minute)
  const windowEnd=new Date(+new Date(slot.ends_at)+(config?.buffer??0)*minute)
  if(one(await q('SELECT a.id FROM appointments a JOIN slots s ON s.id=a.slot_id WHERE s.teacher_id=$1 AND s.starts_at<$3 AND s.ends_at>$2 AND '+active+' AND ($5::uuid IS NULL OR a.id<>$5) LIMIT 1',
    [slot.teacher_id,windowStart,windowEnd,now,excluding])))throw problem(409,'Khung giờ này vừa được đặt hoặc trùng khoảng nghỉ.')
  if(config?.daily) {
    const start=midnight(localDate(slot.starts_at))
    const {n}=one(await q('SELECT COUNT(*)::integer AS n FROM appointments a JOIN slots s ON s.id=a.slot_id WHERE s.teacher_id=$1 AND s.starts_at>=$2 AND s.starts_at<$3 AND '+active+' AND ($5::uuid IS NULL OR a.id<>$5)',
      [slot.teacher_id,start,new Date(+start+dayMs),now,excluding]))
    if(n>=config.daily)throw problem(409,'Ngày này đã đủ số cuộc hẹn.')
  }
}
