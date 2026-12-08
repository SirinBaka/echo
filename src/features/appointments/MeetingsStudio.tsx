import { useState } from 'react'
import { actionError, api, liveConsultation } from '../../app/consultationApi'
import { useConsultationSync } from '../../app/useConsultationSync'
import { ButtonLink, PageHeading } from '../../components/ui'
import { appointmentStatuses } from '../../data/demo'
import { LiveAppointments } from '../consultation/LiveAppointments'
import { shiftDate, vietnamDate } from '../consultation/appointmentDates'
import { period, type Slot } from './GardenMeetings'
import './meetings.css'

type Settings={enabled:boolean;duration:number;buffer:number;window:number;notice:number;daily:number;location:string;inPerson:boolean;online:boolean;
  cancelNotice?:number;reminders?:number[];weekly:{weekday:number;start:string;end:string}[];exceptions:{start:string;end:string;kind:'block'|'open'|'replace'}[]}
const days=['Chủ nhật','Thứ hai','Thứ ba','Thứ tư','Thứ năm','Thứ sáu','Thứ bảy']
const exceptionLabels={block:'Chặn lịch',open:'Mở thêm giờ',replace:'Thay lịch định kỳ trong ngày'}
const stamp=new Intl.DateTimeFormat('vi-VN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'})
const localInput=(value:string)=>new Date(Date.parse(value)+7*3600000).toISOString().slice(0,16)
const toIso=(value:string)=>new Date(value+':00+07:00').toISOString()

export function MeetingsStudio({requestsOnly=false}:{requestsOnly?:boolean}) {
  const [summary,setSummary]=useState<{pending:number;today:number;upcoming:number;completed:number}>()
  useConsultationSync({scope:'teacher-meeting-summary',intervalMs:15000,
    read:()=>api<NonNullable<typeof summary>>('/studio/meeting-summary'),receive:setSummary})
  return <div className="stack meetings">
    <div className="section-row"><PageHeading title="Lịch trao đổi"/><div className="actions">
      <ButtonLink to="/teacher/appointments/availability" secondary>Cấu hình lịch</ButtonLink>
      <ButtonLink to={requestsOnly?'/teacher/appointments':'/teacher/appointments/requests'} secondary>{requestsOnly?'Xem lịch':'Yêu cầu mới'}</ButtonLink>
      <ButtonLink to="/teacher/appointments/analytics" secondary>Thống kê</ButtonLink>
    </div></div>
    {summary&&!requestsOnly&&<dl className="meeting-summary">{([['pending','Chờ xác nhận'],['today','Hẹn hôm nay'],['upcoming','Hẹn sắp tới'],['completed','Đã hoàn thành']] as const).map(([key,label])=><div key={key}><dt>{label}</dt><dd>{summary[key]}</dd></div>)}</dl>}
    <LiveAppointments channel="studio" requestsOnly={requestsOnly}/>
  </div>
}

export function MeetingAvailability() {
  const [settings,setSettings]=useState<Settings>()
  const [preview,setPreview]=useState<Slot[]>([])
  const [conflicts,setConflicts]=useState<{startsAt:string;endsAt:string}[]>([])
  const [busy,setBusy]=useState(false)
  const [feedback,setFeedback]=useState('')
  const [error,setError]=useState('')
  useConsultationSync({enabled:liveConsultation&&!settings,scope:'teacher-availability',read:()=>api<{settings:Settings}>('/studio/meeting-settings'),
    receive:result=>{setSettings(result.settings);setError('')},failed:e=>setError(actionError(e))})
  async function submit(save:boolean) {
    if(!settings||busy)return
    setBusy(true);setFeedback('');setError('')
    try {
      if(save) {
        const result=await api<{conflicts:typeof conflicts}>('/studio/meeting-settings','PUT',settings)
        setConflicts(result.conflicts);setFeedback('Đã lưu lịch làm việc.')
      } else {
        const result=await api<{slots:Slot[]}>('/studio/meeting-settings/preview','POST',settings)
        setPreview(result.slots);setFeedback(result.slots.length?'Đã tạo bản xem trước.':'Cấu hình này chưa sinh khung giờ nào.')
      }
    } catch(e){setError(actionError(e))}
    finally{setBusy(false)}
  }
  return <div className="meetings stack">
    <ButtonLink to="/teacher/appointments" secondary>Về lịch trao đổi</ButtonLink>
    <PageHeading title="Cấu hình lịch làm việc" description="Các ngày và khung giờ dùng giờ Việt Nam."/>
    {error&&<p role="alert">{error}</p>}
    {!settings&&!error&&<p role="status">Đang tải cấu hình…</p>}
    {settings&&<form className="stack" onSubmit={e=>{e.preventDefault();void submit(true)}}>
      <section className="paper booking-sheet stack"><h2>Nhận lịch mới</h2>
        <label className="choice"><input type="checkbox" checked={settings.enabled} onChange={e=>setSettings({...settings,enabled:e.target.checked})}/> Cho phép học sinh đặt lịch</label>
        <div className="meeting-settings-grid">
          <label className="field">Thời lượng<select value={settings.duration} onChange={e=>setSettings({...settings,duration:Number(e.target.value)})}>
            {[15,20,30,45,60].map(n=><option value={n} key={n}>{n} phút</option>)}</select></label>
          <label className="field">Khoảng nghỉ<select value={settings.buffer} onChange={e=>setSettings({...settings,buffer:Number(e.target.value)})}>
            {[0,5,10,15,20].map(n=><option value={n} key={n}>{n} phút</option>)}</select></label>
          <label className="field">Số ngày mở lịch<input type="number" min={1} max={60} required value={settings.window} onChange={e=>setSettings({...settings,window:Number(e.target.value)})}/></label>
          <label className="field">Đặt trước tối thiểu (phút)<input type="number" min={0} max={10080} required value={settings.notice} onChange={e=>setSettings({...settings,notice:Number(e.target.value)})}/></label>
          <label className="field">Hủy trước tối thiểu (phút)<input type="number" min={0} max={10080} required value={settings.cancelNotice??0} onChange={e=>setSettings({...settings,cancelNotice:Number(e.target.value)})}/></label>
          <label className="field">Giới hạn mỗi ngày (0 là không giới hạn)<input type="number" min={0} max={96} required value={settings.daily} onChange={e=>setSettings({...settings,daily:Number(e.target.value)})}/></label>
        </div>
        <label className="choice"><input type="checkbox" checked={settings.inPerson} onChange={e=>setSettings({...settings,inPerson:e.target.checked})}/> Gặp trực tiếp</label>
        <label className="choice"><input type="checkbox" checked={settings.online} onChange={e=>setSettings({...settings,online:e.target.checked})}/> Trao đổi trực tuyến</label>
        <label className="field">Địa điểm gặp trực tiếp<input value={settings.location} maxLength={200} onChange={e=>setSettings({...settings,location:e.target.value})}/></label>
        <fieldset className="field"><legend>Mốc thông báo trước giờ hẹn</legend>
          {([[1440,'24 giờ'],[60,'1 giờ'],[10,'10 phút']] as const).map(([minutes,label])=><label className="choice" key={minutes}>
            <input type="checkbox" checked={(settings.reminders??[1440]).includes(minutes)} onChange={e=>{const current=settings.reminders??[1440];setSettings({...settings,reminders:e.target.checked?[...current,minutes]:current.filter(m=>m!==minutes)})}}/> {label}
          </label>)}
        </fieldset>
      </section>
      <section className="paper booking-sheet stack"><h2>Lịch hằng tuần</h2>
        {!settings.weekly.length&&<p>Thêm ngày và giờ làm việc của bạn.</p>}
        {settings.weekly.map((row,i)=><div className="meeting-settings-grid" key={i}>
          <label className="field">Ngày<select value={row.weekday} onChange={e=>setSettings({...settings,weekly:settings.weekly.map((value,j)=>i===j?{...value,weekday:Number(e.target.value)}:value)})}>{days.map((label,n)=><option value={n} key={label}>{label}</option>)}</select></label>
          {(['start','end'] as const).map(field=><label key={field} className="field">{field==='start'?'Bắt đầu':'Kết thúc'}<input type="time" required value={row[field]} onChange={e=>setSettings({...settings,weekly:settings.weekly.map((value,j)=>i===j?{...value,[field]:e.target.value}:value)})}/></label>)}
          <button type="button" className="quiet-button" onClick={()=>setSettings({...settings,weekly:settings.weekly.filter((_,j)=>i!==j)})}>Bỏ khoảng giờ</button>
        </div>)}
        <button type="button" className="button secondary" disabled={settings.weekly.length>=56} onClick={()=>setSettings({...settings,weekly:[...settings.weekly,{weekday:1,start:'',end:''}]})}>Thêm khoảng giờ</button>
      </section>
      <section className="paper booking-sheet stack"><h2>Ngày nghỉ và giờ đặc biệt</h2>
        {settings.exceptions.map((row,i)=><div className="meeting-settings-grid" key={i}>
          <label className="field">Loại điều chỉnh<select value={row.kind} onChange={e=>setSettings({...settings,exceptions:settings.exceptions.map((value,j)=>i===j?{...value,kind:e.target.value as typeof row.kind}:value)})}>{Object.entries(exceptionLabels).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
          {(['start','end'] as const).map(field=><label key={field} className="field">{field==='start'?'Bắt đầu':'Kết thúc'}<input type="datetime-local" required value={row[field]?localInput(row[field]):''} onChange={e=>setSettings({...settings,exceptions:settings.exceptions.map((value,j)=>i===j?{...value,[field]:e.target.value?toIso(e.target.value):''}:value)})}/></label>)}
          <button type="button" className="quiet-button" onClick={()=>setSettings({...settings,exceptions:settings.exceptions.filter((_,j)=>i!==j)})}>Bỏ điều chỉnh</button>
        </div>)}
        <button className="button secondary" type="button" disabled={settings.exceptions.length>=80} onClick={()=>setSettings({...settings,exceptions:[...settings.exceptions,{kind:'block',start:'',end:''}]})}>Thêm điều chỉnh</button>
      </section>
      <div className="actions"><button type="button" className="button secondary" disabled={busy} onClick={()=>void submit(false)}>Xem trước</button><button className="button primary" disabled={busy}>Lưu cấu hình</button></div>
    </form>}
    {feedback&&<p role="status">{feedback}</p>}
    {!!conflicts.length&&<section className="paper booking-sheet"><h2>Lịch hiện có cần xem lại</h2><p>Các cuộc hẹn này vẫn được giữ.</p><ul>{conflicts.map(slot=><li key={slot.startsAt}>{stamp.format(new Date(slot.startsAt))} · {period(slot)}</li>)}</ul></section>}
    {!!preview.length&&<section className="paper booking-sheet"><h2>Khung giờ xem trước</h2><p className="muted">Tối đa 40 giờ đầu theo cấu hình, trước khi tính lịch đã đặt.</p><ul>{preview.map(slot=><li key={slot.startsAt}>{stamp.format(new Date(slot.startsAt))} · {period(slot)}</li>)}</ul></section>}
  </div>
}

export function MeetingAnalytics() {
  const today=vietnamDate()
  const [span,setSpan]=useState(30)
  const [stats,setStats]=useState<{status:keyof typeof appointmentStatuses;count:number;minutes:number}[]>()
  const [hours,setHours]=useState<{hour:string;count:number}[]>([])
  const [error,setError]=useState('')
  useConsultationSync({scope:'meeting-analytics:'+span,intervalMs:30000,
    read:()=>api<{rows:NonNullable<typeof stats>;hours:{hour:string;count:number}[]}>('/studio/meeting-analytics?'+new URLSearchParams({from:shiftDate(today,-span+1),to:shiftDate(today,1)})),
    receive:({rows,hours})=>{setStats(rows);setHours(hours);setError('')},failed:e=>setError(actionError(e))})
  return <div className="meetings stack"><ButtonLink to="/teacher/appointments" secondary>Về lịch trao đổi</ButtonLink>
    <PageHeading title="Thống kê cuộc hẹn"/><label className="field">Khoảng thời gian<select value={span} onChange={e=>setSpan(Number(e.target.value))}><option value={7}>7 ngày qua</option><option value={30}>30 ngày qua</option></select></label>
    {error?<p role="alert">{error}</p>:!stats?<p role="status">Đang tải…</p>:<section className="paper booking-sheet stack">
      <h2>{stats.reduce((n,x)=>n+x.count,0)} cuộc hẹn</h2>
      {stats.map(row=><p key={row.status}>{appointmentStatuses[row.status]} · {row.count} cuộc hẹn{row.status==='completed'&&' · '+row.minutes+' phút'}</p>)}
      {!!hours.length&&<><h3>Giờ thường được đặt</h3>{hours.map(row=><p key={row.hour}>{row.hour} · {row.count} cuộc hẹn</p>)}</>}
    </section>}
  </div>
}
