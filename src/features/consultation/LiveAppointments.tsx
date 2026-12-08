import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { Link } from 'react-router-dom'
import { actionError, api, ensureGuestSession } from '../../app/consultationApi'
import { useConsultationSync } from '../../app/useConsultationSync'
import { useMeetingUpdates } from '../appointments/useMeetingUpdates'
import { Calendar } from '../../components/Calendar'
import { Dialog } from '../../components/ui'
import { appointmentStatuses, dateLabel, type Appointment } from '../../data/demo'
import { mondayOf, shiftDate, vietnamDate } from './appointmentDates'
import '../../styles/appointment.css'

type Slot = {id:string; startsAt:string; endsAt:string}
type Filter = 'upcoming' | 'pending' | 'confirmed' | 'past'
const time = new Intl.DateTimeFormat('vi-VN', {timeZone:'Asia/Ho_Chi_Minh', hour:'2-digit', minute:'2-digit', hourCycle:'h23'})
const deadline = new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'})
const filters: [Filter,string][] = [['upcoming','Sắp tới'],['pending','Chờ xác nhận'],['confirmed','Đã xác nhận'],['past','Lịch sử']]
const slotDate = (slot:Slot) => vietnamDate(new Date(slot.startsAt))
const appointmentStart = (item:Appointment) => item.startsAt ?? item.date + 'T' + item.time + ':00+07:00'
const expirationTime=(item:Appointment)=>Date.parse(item.holdUntil??appointmentStart(item))
const weekdays=['Thứ hai','Thứ ba','Thứ tư','Thứ năm','Thứ sáu','Thứ bảy','Chủ nhật']

function useScheduleNow() {
  const [now,setNow]=useState(Date.now)
  useEffect(()=>{
    const update=()=>setNow(Date.now())
    const timer=window.setInterval(update,30000)
    window.addEventListener('focus',update)
    return ()=>{window.clearInterval(timer);window.removeEventListener('focus',update)}
  },[])
  return now
}

function downloadCalendar(item:Appointment) {
  const utc = (value:string) => new Date(value).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//ECHORICAL//Appointments//VI','BEGIN:VEVENT',
    'UID:' + item.id + '@echorical','DTSTAMP:' + utc(new Date().toISOString()), 'DTSTART:' + utc(appointmentStart(item)),
    'DTEND:' + utc(item.endsAt!), 'SUMMARY:Lich hen ECHORICAL','END:VEVENT','END:VCALENDAR','']
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'}))
  const link = document.createElement('a')
  link.href = url
  link.download = 'echorical-' + item.date + '.ics'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url),1000)
}

export function LiveAppointments({channel='guest',requestsOnly=false}:{channel?:'guest'|'studio';requestsOnly?:boolean}) {
  return channel==='studio'?<StudioSchedule requestsOnly={requestsOnly}/>:<StudentSchedule/>
}

function StudentSchedule() {
  const [slots,setSlots] = useState<Slot[]>([])
  const [items,setItems] = useState<Appointment[]>([])
  const [error,setError] = useState('')
  const [syncError,setSyncError] = useState('')
  const [ready,setReady] = useState(false)
  const [busy,setBusy] = useState(false)
  const [date,setDate] = useState('')
  const [selection,setSelection] = useState('')
  const [feedback,setFeedback] = useState('')
  const [filter,setFilter] = useState<Filter>('upcoming')
  const [cancellation,setCancellation] = useState<Appointment>()
  const key = useRef('')
  const now = useScheduleNow()
  const today = vietnamDate(new Date(now))
  const days = [...new Set(slots.map(slotDate))]
  const activeDate = date || days[0] || today
  const visibleSlots = slots.filter(slot => slotDate(slot)===activeDate)
  const selectedSlot = visibleSlots.find(slot => slot.id===selection)
  const upcoming = (item:Appointment) => ['pending','confirmed','in_progress'].includes(item.status) && Date.parse(appointmentStart(item))>now && (item.status!=='pending'||expirationTime(item)>now)
  const visibleAppointments = items.filter(item => filter==='past' ? !upcoming(item) : upcoming(item) && (filter==='upcoming' || item.status===filter))
    .sort((a,b) => (Date.parse(appointmentStart(a))-Date.parse(appointmentStart(b))) * (filter==='past'?-1:1))

  const read=()=>Promise.all([api<{appointments:Appointment[]}>('/guest/appointments'),
    api<{slots:Slot[]}>('/guest/slots')])
  function apply([a,s]:Awaited<ReturnType<typeof read>>) {
    setItems(a.appointments)
    setSlots(s.slots)
    setReady(true)
    setSyncError('')
  }
  const load=async()=>apply(await read())
  useConsultationSync({enabled:!busy,scope:'guest',read,receive:apply,failed:e=>setSyncError(actionError(e))})

  async function action(work:()=>Promise<unknown>,success:string) {
    if(busy) return
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      await work()
      setFeedback(success)
      await load().catch(e=>setError(actionError(e)))
    } catch(e) {
      setError(actionError(e))
      await load().catch(()=>{})
    } finally {
      setBusy(false)
    }
  }

  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(!selectedSlot) return
    const form = event.currentTarget
    const values = new FormData(form)
    const requestKey = key.current ||= crypto.randomUUID()
    void action(async()=>{
      await ensureGuestSession()
      await api('/guest/appointments','POST',{slotId:selectedSlot.id,type:values.get('type'),note:values.get('note'),key:requestKey})
      form.reset()
      key.current=''
      setSelection('')
      setFilter('upcoming')
    },'Đã gửi yêu cầu đặt lịch.')
  }

  return <div className="booking-workspace stack">
    {(error||syncError) && <p role="alert" className="field-error">{error||syncError} <button type="button" className="button secondary" onClick={()=>void load().then(()=>setError('')).catch(e=>setError(actionError(e)))}>Tải lại</button></p>}
    {!ready&&!error&&!syncError&&<p role="status">Đang tải lịch…</p>}
    {ready&&<div className="appointment-layout live-booking">
      <section className="paper booking-sheet stack"><h2>Chọn ngày</h2>
        <Calendar selected={visibleSlots.length?activeDate:''} choose={value=>{setDate(value);setSelection('');key.current=''}} available={days} todayDate={today} future/>
        {days.length ? <p className="booking-legend">Ngày còn khung giờ</p> : <p className="muted">Hiện chưa có khung giờ mở.</p>}
      </section>
      <form className="paper booking-sheet booking-form stack" onSubmit={submit} onChange={()=>{key.current=''}}>
        <div className="booking-form-heading"><h2>Chọn giờ trao đổi</h2><p aria-live="polite">{visibleSlots.length&&`${dateLabel(activeDate)} · `}Giờ Việt Nam</p></div>
        {visibleSlots.length ? <fieldset className="field"><legend>Khung giờ còn trống</legend><div className="live-slot-grid">
          {visibleSlots.map(slot=><label key={slot.id} className="choice">
            <input name="slot" type="radio" value={slot.id} disabled={busy} checked={selection===slot.id} onChange={()=>setSelection(slot.id)}/>
            <span>{time.format(new Date(slot.startsAt))} – {time.format(new Date(slot.endsAt))}</span>
          </label>)}
        </div></fieldset>:<p className="booking-empty">{days.length?'Ngày này chưa có giờ trống. Hãy chọn một ngày có dấu chấm trên lịch.':'Bạn có thể quay lại sau để xem khung giờ mới.'}</p>}
        {selection&&!selectedSlot&&<p role="status">Khung giờ vừa chọn không còn trống. Bạn có thể chọn một giờ khác.</p>}
        <label className="field">Hình thức trao đổi<select name="type" disabled={busy}><option>Trực tiếp tại trường</option><option>Trao đổi trực tuyến</option></select></label>
        <label className="field">Ghi chú (tùy chọn)<textarea name="note" disabled={busy} maxLength={500} rows={3}/></label>
        <button disabled={busy||!selectedSlot} className="button primary">Gửi yêu cầu</button>
      </form>
    </div>}
    {feedback&&<p role="status">{feedback}</p>}
    {ready&&<section className="booking-requests stack"><h2>Lịch của mình</h2>
      <div className="booking-filters" role="group" aria-label="Lọc lịch tư vấn">
        {filters.map(([value,label])=><button key={value} type="button" aria-pressed={filter===value} onClick={()=>setFilter(value)}
          className="quiet-button">{label}</button>)}
      </div>
      {!visibleAppointments.length&&<p className="booking-empty">Chưa có yêu cầu đặt lịch trong mục này.</p>}
      {visibleAppointments.map(item=><article key={item.id} className="paper booking-sheet stack">
        <div className="section-row"><strong>{dateLabel(item.date)} · {item.time}</strong><AppointmentState item={item} now={now}/></div>
        <p>{item.type}</p>
        {upcoming(item)&&item.status==='pending'&&item.holdUntil&&<p className="muted">Hạn xác nhận {deadline.format(new Date(item.holdUntil))}</p>}
        {upcoming(item)&&<div className="actions">
          {item.status==='confirmed'&&item.endsAt&&<button className="button secondary" onClick={()=>downloadCalendar(item)}><Download size={16} aria-hidden="true"/>Lưu vào lịch cá nhân</button>}
          <button className="button secondary" disabled={busy} onClick={()=>setCancellation(item)}>Hủy yêu cầu</button>
        </div>}
      </article>)}
    </section>}
    {cancellation&&<Dialog title="Hủy yêu cầu đặt lịch?" onClose={()=>{if(!busy)setCancellation(undefined)}}>
      <p><CalendarDays size={18} aria-hidden="true"/> {dateLabel(cancellation.date)} · {cancellation.time}</p>
      {error&&<p role="alert">{error}</p>}
      <div className="actions"><button className="button secondary" disabled={busy} onClick={()=>setCancellation(undefined)}>Giữ lịch</button>
        <button className="button primary" disabled={busy} onClick={()=>void action(async()=>{
          await api('/guest/appointments/'+cancellation.id,'PATCH',{status:'canceled'})
          setCancellation(undefined)
        },'Đã hủy lịch.')}>Hủy lịch</button></div>
    </Dialog>}
  </div>
}

function AppointmentState({item,now}:{item:Appointment;now:number}) {
  const expired=item.endReason==='expired'||(item.status==='pending'&&expirationTime(item)<=now)
  const label=expired?'Hết hạn':item.status==='pending'?'Chờ xác nhận':appointmentStatuses[item.status]
  return <span className={'appointment-state appointment-state--'+(expired?'canceled':item.status)}>{label}</span>
}

function monthOffset(date:string,offset:number) {
  const value=new Date(date.slice(0,7)+'-01T00:00:00Z')
  value.setUTCMonth(value.getUTCMonth()+offset)
  return value.toISOString().slice(0,10)
}

function StudioSchedule({requestsOnly}:{requestsOnly:boolean}) {
  const [anchor,setAnchor]=useState(vietnamDate)
  const [view,setView]=useState<'day'|'week'|'month'|'list'>(()=>window.matchMedia('(max-width: 720px)').matches?'list':'week')
  const week=view==='month'?monthOffset(anchor,0):view==='day'?anchor:mondayOf(anchor)
  const [data,setData]=useState<{week:string;end:string;items:Appointment[];pending:Appointment[]}>()
  const [revision,setRevision]=useState(0)
  const [open,setOpen]=useState<Appointment>()
  const [cancel,setCancel]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [syncError,setSyncError]=useState('')
  const [feedback,setFeedback]=useState('')
  const now=useScheduleNow()
  const weekEnd=view==='month'?monthOffset(week,1):shiftDate(week,view==='day'?1:7)
  const length=Math.round((Date.parse(weekEnd)-Date.parse(week))/86400000)
  const extraDate=open&&(open.date<week||open.date>=weekEnd)?open.date:undefined
  const studioAppointments=(query:string)=>api<{appointments:Appointment[]}>('/studio/appointments?'+query)
  const eventRevision=useMeetingUpdates(true)
  useConsultationSync({enabled:!busy,scope:`studio:${week}:${weekEnd}:${revision}:${eventRevision}:${extraDate??''}`,intervalMs:10000,
    read:()=>Promise.all([studioAppointments(`from=${week}&to=${weekEnd}`),studioAppointments('pending=true'),
      extraDate?studioAppointments(`from=${extraDate}&to=${shiftDate(extraDate,1)}`):undefined]),
    receive:([weekly,queue,extra])=>{
      setData({week,end:weekEnd,items:weekly.appointments,pending:queue.appointments})
      setSyncError('')
      setOpen(current=>current && ((extra??weekly).appointments.find(item=>item.id===current.id)??current))
    },
    failed:e=>setSyncError(actionError(e)),
  })

  async function update(status:'confirmed'|'canceled') {
    if(!open||busy)return
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      await api('/studio/appointments/'+open.id,'PATCH',{status})
      setFeedback(status==='confirmed'?'Đã xác nhận lịch.':'Đã hủy lịch.')
      setOpen(undefined)
      setCancel(false)
    } catch(e) {
      setError(actionError(e))
      return
    } finally {
      setBusy(false)
    }
    setRevision(previous=>previous+1)
  }
  const loaded=data?.week===week&&data.end===weekEnd
  const items=(loaded?data.items:[]).slice().sort((a,b)=>appointmentStart(a).localeCompare(appointmentStart(b)))
  const pending=data?.pending.filter(item=>expirationTime(item)>now)??[]
  const actionable=open&&['pending','confirmed'].includes(open.status)&&Date.parse(appointmentStart(open))>now&&(open.status!=='pending'||expirationTime(open)>now)
  const move=(delta:number)=>setAnchor(view==='month'?monthOffset(anchor,delta):shiftDate(anchor,view==='day'?delta:7*delta))
  const viewLabel={day:'Lịch ngày',week:'Lịch tuần',month:'Lịch tháng',list:'Lịch tuần'}[view]
  return <div className="booking-workspace stack">
    {((error&&!open)||syncError)&&<p role="alert">{error&&!open?error:syncError} <button className="quiet-button" onClick={()=>setRevision(previous=>previous+1)}>Tải lại</button></p>}
    {feedback&&<p role="status">{feedback}</p>}
    {(requestsOnly||!!pending.length)&&<section className="paper booking-sheet stack"><h2>Chờ xác nhận</h2>
      {!pending.length&&<p>{data?'Không có yêu cầu đang chờ.':'Đang tải yêu cầu…'}</p>}
      <ul className="schedule-queue">{pending.map(item=><li key={item.id}>
        <button className="quiet-button" onClick={()=>{setError('');setOpen(item)}}>{dateLabel(item.date)} · {item.time}</button>
        {item.holdUntil&&<span className="muted">Hạn xác nhận {deadline.format(new Date(item.holdUntil))}</span>}
      </li>)}</ul>
    </section>}
    {!requestsOnly&&<section className="paper booking-sheet stack" aria-labelledby="schedule-title">
      <div className="section-row"><h2 id="schedule-title">{viewLabel}</h2><div className="booking-filters" role="group" aria-label="Cách xem lịch">
        {([['day','Theo ngày'],['week','Theo tuần'],['month','Theo tháng'],['list','Danh sách']] as const).map(([value,label])=>
          <button key={value} className="quiet-button" aria-pressed={view===value} onClick={()=>setView(value)}>{label}</button>)}
      </div></div>
      <div className="schedule-navigation">
        <button className="icon-button" aria-label="Khoảng thời gian trước" onClick={()=>move(-1)}><ChevronLeft size={18}/></button>
        <strong aria-live="polite">{dateLabel(week)}{length>1&&' – '+dateLabel(shiftDate(weekEnd,-1))}</strong>
        <button className="icon-button" aria-label="Khoảng thời gian tiếp theo" onClick={()=>move(1)}><ChevronRight size={18}/></button>
        <button className="quiet-button" onClick={()=>setAnchor(vietnamDate())}>Hôm nay</button>
      </div>
      {!loaded&&!syncError&&<p role="status">Đang tải lịch…</p>}
      {loaded&&!items.length&&<p className="booking-empty">Chưa có lịch trao đổi trong khoảng thời gian này.</p>}
      {!!items.length&&<div className={'schedule-days schedule-days--'+view} style={{'--first-day':(new Date(week+'T12:00:00Z').getUTCDay()+6)%7+1} as CSSProperties}>
        {Array.from({length},(_,i)=>{
          const date=shiftDate(week,i)
          const label=weekdays[(new Date(date+'T12:00:00Z').getUTCDay()+6)%7]
          const dayItems=items.filter(item=>item.date===date)
          return <section key={date} className={'schedule-day'+(dayItems.length?'':' schedule-day--empty')}>
            <h3>{label}<small>{dateLabel(date)}</small></h3>
            {dayItems.map(item=><button className="schedule-entry" key={item.id} onClick={()=>{setError('');setOpen(item)}}>
              <strong>{item.time}{item.endsAt&&' – '+time.format(new Date(item.endsAt))}</strong><AppointmentState item={item} now={now}/>
              {item.code&&<small>{item.code} · {item.type}</small>}
            </button>)}
          </section>
        })}
      </div>}
    </section>}
    {open&&<Dialog title={cancel?'Hủy lịch tư vấn?':'Chi tiết lịch tư vấn'} onClose={()=>{if(!busy){setOpen(undefined);setCancel(false);setError('')}}}>
      <p>{dateLabel(open.date)} · {open.time} <AppointmentState item={open} now={now}/></p>
      <p>{open.type}</p>
      {open.note&&<p className="preserve-text">{open.note}</p>}
      <Link className="text-link" to={'/teacher/appointments/'+open.id} onClick={()=>setOpen(undefined)}>Mở chi tiết và quản lý cuộc hẹn</Link>
      {open.status==='pending'&&open.holdUntil&&<p className="muted">Hạn xác nhận {deadline.format(new Date(open.holdUntil))}</p>}
      {error&&<p role="alert">{error}</p>}
      {actionable&&<div className="actions">
        {cancel?<button className="button secondary" disabled={busy} onClick={()=>setCancel(false)}>Giữ lịch</button>:open.status==='pending'&&
          <button className="button primary" disabled={busy} onClick={()=>void update('confirmed')}>Xác nhận</button>}
        <button className="button secondary" disabled={busy} onClick={()=>cancel?void update('canceled'):setCancel(true)}>Hủy lịch</button>
      </div>}
    </Dialog>}
  </div>
}
