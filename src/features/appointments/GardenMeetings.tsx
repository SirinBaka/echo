import { useEffect, useRef, useState } from 'react'
import { CalendarDays, Clock3, Leaf } from 'lucide-react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { actionError, api, ensureGuestSession, liveConsultation } from '../../app/consultationApi'
import { useConsultationSync } from '../../app/useConsultationSync'
import { Calendar } from '../../components/Calendar'
import { ButtonLink, Dialog, MotionPlaceholder, MotionSubmitIcon, PageHeading } from '../../components/ui'
import { appointmentStatuses, dateLabel, type Appointment } from '../../data/demo'
import { shiftDate, vietnamDate } from '../consultation/appointmentDates'
import { useMeetingUpdates } from './useMeetingUpdates'
import '../../styles/appointment.css'
import './meetings.css'

type Teacher={id:string;name:string;formats:string[];duration:number|null;window:number;location:string}
type Config={enabled:boolean;teachers:Teacher[]}
export type Slot={id:string;startsAt:string;endsAt:string}
export type Detail={item:Appointment&{teacher:string;teacherId:string;location?:string;meetingUrl?:string;createdAt:string};history:{status:string;createdAt:string;message?:string;startsAt?:string;endsAt?:string}[];proposal:{id:string;initiatedBy:'student'|'teacher';startsAt:string;endsAt:string;message:string}|null}
const time=new Intl.DateTimeFormat('vi-VN',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Ho_Chi_Minh'})
const stamp=new Intl.DateTimeFormat('vi-VN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'})
const minutes=(slot:Slot)=>Math.round((Date.parse(slot.endsAt)-Date.parse(slot.startsAt))/60000)
export const period=(slot:{startsAt?:string;endsAt?:string})=>slot.startsAt&&slot.endsAt?
  [slot.startsAt,slot.endsAt].map(value=>time.format(new Date(value))).join(' – '):''
export const stateLabel=(item:Appointment)=>item.endReason==='expired'?'Hết hạn':appointmentStatuses[item.status]
const openStatus=(item:Appointment)=>item.status==='pending'||item.status==='confirmed'
const future=(item:Appointment)=>Boolean(item.startsAt&&Date.parse(item.startsAt)>Date.now())
const relative=new Intl.RelativeTimeFormat('vi',{numeric:'always'})
function remaining(value:string) {
  const mins=(Date.parse(value)-Date.now())/60000
  if(mins>=1440)return relative.format(Math.ceil(mins/1440),'day')
  if(mins>=60)return relative.format(Math.ceil(mins/60),'hour')
  return relative.format(Math.max(1,Math.ceil(mins)),'minute')
}
const events:Record<string,string>={...appointmentStatuses,rescheduled:'Đã đổi giờ hẹn',reschedule_requested:'Đã đề xuất đổi lịch',reschedule_declined:'Đã từ chối giờ mới',details_updated:'Đã cập nhật thông tin tham gia'}
const stageNames=['Hình thức','Ngày và giờ','Ghi chú','Kiểm tra']
type MeetingAction={action:string;slotId?:string;proposalId?:string;message?:string;location?:string;meetingUrl?:string|null}

export function MeetingLanding() {
  const [config,setConfig]=useState<Config>()
  const [error,setError]=useState('')
  useConsultationSync({enabled:liveConsultation,scope:'meeting-landing',intervalMs:30000,read:()=>api<Config>('/guest/meetings/config'),
    receive:result=>{setConfig(result);setError('')},failed:e=>setError(actionError(e))})
  return <div className="wrap inner-page meetings">
    <div className="meeting-hero">
      <div><PageHeading eyebrow="Garden Meetings" title="Một cuộc hẹn để sẻ chia." description="Hãy chọn một khoảng thời gian phù hợp để trao đổi cùng cô tư vấn."/>
        <div className="actions">
          {config?.enabled&&config.teachers.length>0&&<ButtonLink to="/appointments/book" arrow>Đặt lịch trao đổi</ButtonLink>}
          <ButtonLink to="/appointments/me" secondary>Lịch hẹn của tôi</ButtonLink>
        </div>
        {error&&<p role="alert">{error}</p>}
        {config&&!config.enabled&&<p role="status">Hiện đang tạm dừng nhận lịch mới.</p>}
        {config?.enabled&&!config.teachers.length&&<p role="status">Hiện chưa có giáo viên mở lịch.</p>}
      </div>
      <svg className="meeting-art" viewBox="0 0 340 228" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M31 193c53-15 225-15 277 0M90 164v23m-34-23v23m207-23v23m-34-23v23M47 112l8 51h43l9-29H54m218-22-8 51h-43l-9-29h53m-97 20v30m-23 0h46m-25-41c-24 0-41 4-41 7s17 7 41 7 41-4 41-7-17-7-41-7"/>
        <path d="M104 107V42h130v65zM104 59h130m-103-26v18m77-18v18m-82 24h11m13 0h11m13 0h11m13 0h11m-83 14h11m13 0h11m13 0h11m13 0h11"/>
        <circle cx="264" cy="60" r="18"/><path d="M264 49v12h8M26 142c7-28 23-56 46-79m-29 41c-11-1-17-10-18-19 10 2 16 8 18 19Zm12-19c11 0 22-9 25-18-12 1-20 8-25 18Zm229 66c16-15 23-36 24-55m-7 36c-9-4-12-13-11-23 10 7 12 12 11 23Z"/>
      </svg>
    </div>
    {!!config?.teachers.length&&<section className="meeting-teachers"><h2>Giáo viên tư vấn</h2>{config.teachers.map(teacher=><article className="paper booking-sheet" key={teacher.id}>
      <Leaf size={22} aria-hidden="true"/><div><h3>{teacher.name}</h3><p>Giáo viên tâm lý học đường</p>
      <p className="muted">{teacher.formats.join(' · ')}{teacher.duration&&' · '+teacher.duration+' phút'}</p></div>
    </article>)}</section>}
    <p className="muted">Lịch trao đổi không phải kênh hỗ trợ khẩn cấp. <Link to="/support#support-options">Xem thông tin hỗ trợ</Link>.</p>
  </div>
}

function SlotPicker({teacherId,type,windowDays,studio=false,exclude,selection,choose}:{
  teacherId:string;type:string;windowDays:number;studio?:boolean;exclude?:string;selection?:Slot;choose:(slot:Slot|undefined)=>void
}) {
  const [day,setDay]=useState(()=>selection?vietnamDate(new Date(selection.startsAt)):'')
  const [slots,setSlots]=useState<Slot[]>()
  const [labels,setLabels]=useState<Record<string,string>>()
  const [error,setError]=useState('')
  const [lost,setLost]=useState(false)
  const today=vietnamDate()
  const end=shiftDate(today,windowDays)
  useConsultationSync({scope:'meeting-slots:'+teacherId+':'+type+':'+today,
    read:()=>api<{slots:Slot[];days?:Record<string,string>}>((studio?'/studio/meeting-options':'/guest/meetings/availability')+'?'+new URLSearchParams({from:today,to:end,teacherId,type})),
    receive:({slots,days})=>{
      setSlots(slots.filter(slot=>slot.id!==exclude));setError('')
      const names:Record<string,string>={open:'Còn khung giờ',full:'Đã kín lịch',closed:'Giáo viên nghỉ hoặc chặn lịch',unavailable:'Không nhận lịch'}
      if(days)setLabels(Object.fromEntries(Object.entries(days).map(([key,value])=>[key,names[value]])))
      if(selection&&!slots.some(slot=>slot.id===selection.id)){setLost(true);choose(undefined)}
    },failed:e=>setError(actionError(e)),
  })
  const days=[...new Set((slots??[]).map(slot=>vietnamDate(new Date(slot.startsAt))))]
  const times=(slots??[]).filter(slot=>vietnamDate(new Date(slot.startsAt))===day)
  return <div className="meeting-picker">
    <div>
      <Calendar selected={day} choose={date=>{setDay(date);setLost(false);choose(undefined)}} future todayDate={today} through={shiftDate(end,-1)} available={days} dayLabels={labels}/>
      <p className="booking-legend">Ngày còn khung giờ · Giờ Việt Nam</p>
    </div>
    <div className="stack">
      <h3>{day?dateLabel(day):'Chọn một ngày trên lịch'}</h3>
      {lost&&<p role="status">Giờ vừa chọn không còn trống. Hãy chọn một giờ khác.</p>}
      {error?<p role="alert">{error}</p>:!slots?<MotionPlaceholder label="Đang tải khung giờ…"/>:!days.length?<p>Hiện không có khung giờ còn trống.</p>:day&&!times.length?<p>Ngày này đã hết khung giờ.</p>:null}
      <div className="meeting-slots">{times.map(slot=><button className="button secondary" type="button" aria-pressed={selection?.id===slot.id} key={slot.id} onClick={()=>{setLost(false);choose(slot)}}>{period(slot)} <small>{minutes(slot)} phút</small></button>)}</div>
    </div>
  </div>
}

export function BookMeeting() {
  const [config,setConfig]=useState<Config>()
  const [teacherId,setTeacher]=useState('')
  const [type,setType]=useState('')
  const [slot,setSlot]=useState<Slot>()
  const [step,setStep]=useState(0)
  const [note,setNote]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [key,setKey]=useState('')
  const heading=useRef<HTMLHeadingElement>(null)
  useEffect(()=>{if(step>0)heading.current?.focus({preventScroll:true})},[step])
  const navigate=useNavigate()
  const teacher=config?.teachers.find(item=>item.id===teacherId)
  useConsultationSync({scope:'meeting-book',enabled:liveConsultation,intervalMs:30000,read:()=>api<Config>('/guest/meetings/config'),
    receive:result=>setConfig(result),failed:e=>setError(actionError(e))})
  async function submit() {
    if(!slot||busy||!config?.enabled||!teacher?.formats.includes(type))return
    const requestKey=key||crypto.randomUUID()
    setKey(requestKey);setBusy(true);setError('')
    try {
      await ensureGuestSession()
      const {id}=await api<{id:string}>('/guest/appointments','POST',{slotId:slot.id,type,note,key:requestKey})
      navigate('/appointments/'+id,{replace:true,state:{booked:true}})
    } catch(e) {
      setError(actionError(e))
      if(e instanceof Error&&'status' in e&&(e.status===409||e.status===404)){setSlot(undefined);setStep(1);setKey('')}
    } finally{setBusy(false)}
  }
  function move(next:number) {setStep(next);setError('')}
  return <div className="wrap inner-page meetings stack">
    <ButtonLink to="/appointments" secondary>Garden Meetings</ButtonLink>
    <PageHeading title="Đặt lịch trao đổi"/>
    <ol className="meeting-stepper">{stageNames.map((label,i)=><li aria-current={step===i?'step':undefined} key={label}>{label}</li>)}</ol>
    {!liveConsultation?<p>Đặt lịch trực tiếp cần bản ECHORICAL kết nối máy chủ.</p>:!config?.enabled&&!error?<p role="status">{config?'Hiện đang tạm dừng nhận lịch mới.':'Đang tải cấu hình…'}</p>:null}
    {config?.enabled&&<section key={step} className="paper booking-sheet meeting-wizard stack">
      <h2 tabIndex={-1} ref={heading}>{stageNames[step]}</h2>
      {step===0&&<>
        <label className="field">Giáo viên<select value={teacherId} onChange={e=>{setTeacher(e.target.value);setType('');setSlot(undefined);setKey('')}}>
          <option value="">Chọn giáo viên</option>{config.teachers.map(t=><option value={t.id} key={t.id}>{t.name}</option>)}
        </select></label>
        {teacher&&<label className="field">Hình thức trao đổi<select value={type} onChange={e=>{setType(e.target.value);setSlot(undefined);setKey('')}}>
          <option value="">Chọn hình thức</option>{teacher.formats.map(value=><option key={value}>{value}</option>)}</select></label>}
        {type==='Trực tiếp tại trường'&&teacher?.location&&<p>Địa điểm {teacher.location}</p>}
        {type==='Trao đổi trực tuyến'&&<p>Thông tin tham gia được cung cấp sau khi xác nhận.</p>}
      </>}
      {step===1&&teacher&&<SlotPicker key={teacher.id+type} teacherId={teacher.id} type={type} windowDays={teacher.window} selection={slot} choose={value=>{setSlot(value);setKey('')}}/>}
      {step===2&&<label className="field">Ghi chú (tùy chọn)<textarea rows={4} maxLength={500} value={note} onChange={e=>{setNote(e.target.value);setKey('')}}/>
        <small>Ghi chú chỉ dành cho giáo viên phụ trách. Bạn có thể để trống.</small></label>}
      {step===3&&slot&&<dl className="meeting-facts"><dt>Giáo viên</dt><dd>{teacher?.name}</dd><dt>Ngày và giờ</dt><dd>{stamp.format(new Date(slot.startsAt))} · {minutes(slot)} phút</dd><dt>Hình thức</dt><dd>{type}</dd>
        {type==='Trực tiếp tại trường'&&teacher?.location&&<><dt>Địa điểm</dt><dd>{teacher.location}</dd></>}
        {note&&<><dt>Ghi chú</dt><dd className="preserve-text">{note}</dd></>}</dl>}
      <div className="actions">
        {step>0&&<button className="button secondary" disabled={busy} onClick={()=>move(step-1)}>Quay lại</button>}
        {step<3?<button className="button primary" disabled={(step===0&&(!teacher||!type))||(step===1&&!slot)} onClick={()=>move(step+1)}>Tiếp tục</button>:
          <button type="button" className="button primary motion-submit" aria-busy={busy} disabled={busy||!slot} onClick={()=>void submit()}>{busy?'Đang gửi…':'Gửi yêu cầu đặt lịch'} <MotionSubmitIcon pending={busy}/></button>}
      </div>
    </section>}
    {error&&<p role="alert">{error}</p>}
    <p className="muted">Lịch hẹn được lưu theo phiên trên trình duyệt này. Gặp mặt hoặc gọi trực tuyến có thể tiết lộ danh tính.</p>
  </div>
}

export function MyMeetings() {
  const [data,setData]=useState<{scope:string;items:Appointment[];more:boolean}>()
  const [error,setError]=useState('')
  const [tab,setTab]=useState<keyof typeof tabs>('upcoming')
  const [page,setPage]=useState(1)
  const tabs={upcoming:'Sắp tới',pending:'Chờ xác nhận',proposal:'Đề xuất đổi lịch',completed:'Đã hoàn thành',closed:'Lịch sử'}
  const revision=useMeetingUpdates(liveConsultation&&Boolean(data?.items.length),true)
  const scope='meeting-list:'+tab+':'+page
  useConsultationSync({enabled:liveConsultation,scope:scope+':'+revision,intervalMs:15000,
    read:()=>api<{items:Appointment[];more:boolean}>('/guest/meetings/me?'+new URLSearchParams({filter:tab,page:String(page)})),
    receive:result=>{setData({scope,...result});setError('')},failed:e=>setError(actionError(e))})
  const rows=data?.scope===scope?data.items:[]
  return <div className="wrap inner-page meetings stack"><PageHeading title="Những cuộc hẹn của tôi"/>
    <ButtonLink to="/appointments" secondary>Garden Meetings</ButtonLink>
    <div role="group" aria-label="Lọc lịch hẹn" className="booking-filters">{Object.entries(tabs).map(([key,label])=><button className="quiet-button" aria-pressed={tab===key} key={key} onClick={()=>{setTab(key as keyof typeof tabs);setPage(1)}}>{label}</button>)}</div>
    {error?<p role="alert">{error}</p>:data?.scope!==scope&&liveConsultation?<p role="status">Đang tải lịch hẹn…</p>:!rows.length?<p>Chưa có cuộc hẹn trong mục này.</p>:null}
    {rows.map(item=><article key={item.id} className="paper booking-sheet meeting-list-row">
      <div><strong>{dateLabel(item.date)} · {item.time}</strong><p>{item.code} · {item.teacher} · {item.type}</p></div>
      <span className="appointment-state">{item.hasProposal?'Có đề xuất đổi lịch':stateLabel(item)}</span><ButtonLink secondary to={'/appointments/'+item.id}>Xem chi tiết</ButtonLink>
    </article>)}
    {(page>1||data?.more)&&<nav className="actions" aria-label="Phân trang lịch hẹn"><button className="quiet-button" disabled={page===1} onClick={()=>setPage(page-1)}>Trang trước</button>
      <span>Trang {page}</span><button className="quiet-button" disabled={!data?.more||data.scope!==scope} onClick={()=>setPage(page+1)}>Trang tiếp theo</button></nav>}
  </div>
}

export function downloadMeeting(item:Appointment) {
  const utc=(value:string)=>new Date(value).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')
  if(!item.startsAt||!item.endsAt)return
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//ECHORICAL//Garden Meetings//VI','BEGIN:VEVENT','UID:'+item.id+'@echorical',
    'DTSTAMP:'+utc(new Date().toISOString()),'DTSTART:'+utc(item.startsAt),'DTEND:'+utc(item.endsAt),'SUMMARY:ECHORICAL — Cuộc hẹn trao đổi','END:VEVENT','END:VCALENDAR','']
  const url=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'}))
  const a=document.createElement('a');a.href=url;a.download='echorical-'+item.date+'.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}

export function MeetingDetail({studio=false,reschedule=false}:{studio?:boolean;reschedule?:boolean}) {
  const {id}=useParams()
  const [data,setData]=useState<Detail>()
  const [error,setError]=useState('')
  const [feedback,setFeedback]=useState('')
  const [busy,setBusy]=useState(false)
  const [confirm,setConfirm]=useState<'cancel'|'reject'>()
  const [decisionNote,setDecisionNote]=useState('')
  const [proposing,setProposing]=useState(reschedule)
  const [slot,setSlot]=useState<Slot>()
  const [note,setNote]=useState('')
  const path='/'+(studio?'studio':'guest')+'/meetings/'+id
  const navigate=useNavigate()
  const {state}=useLocation()
  const revision=useMeetingUpdates(liveConsultation&&Boolean(data),!studio)
  useConsultationSync({enabled:Boolean(id)&&liveConsultation&&!busy,scope:path+':'+revision,intervalMs:10000,read:()=>api<Detail>(path),
    receive:result=>setData(result),failed:e=>{setError(actionError(e));if(e instanceof Error&&'status' in e&&[401,403,404].includes(Number(e.status)))setData(undefined)}})
  async function send(input:MeetingAction|'confirmed'|'canceled') {
    setBusy(true);setError('');setFeedback('')
    try {
      if(typeof input==='string')await api('/'+(studio?'studio':'guest')+'/appointments/'+id,'PATCH',{
        ...(studio?{status:input}:{}),...(input==='canceled'&&decisionNote?{message:decisionNote}:{})})
      else await api(path+'/actions','POST',input)
      setData(await api<Detail>(path))
      setFeedback('Đã cập nhật cuộc hẹn.');setConfirm(undefined);setDecisionNote('');setProposing(false);setNote('');setSlot(undefined)
      if(reschedule)navigate('/appointments/'+id,{replace:true})
    } catch(e){setError(actionError(e))}
    finally{setBusy(false)}
  }
  const item=data?.item
  const active=Boolean(item&&openStatus(item)&&future(item))
  const peer=studio?'teacher':'student'
  const content=<div className="meetings stack">
    <ButtonLink to={studio?'/teacher/appointments':'/appointments/me'} secondary>{studio?'Về lịch trao đổi':'Lịch hẹn của tôi'}</ButtonLink>
    {error&&<p role="alert">{error}</p>}
    {!item&&!error&&<p role="status">Đang tải cuộc hẹn…</p>}
    {item&&data&&<>
      <PageHeading title={reschedule?'Đề xuất đổi lịch':state?.booked?'Yêu cầu đặt lịch đã được gửi.':'Cuộc hẹn trao đổi'} description={item.code}/>
      {state?.booked&&<p role="status" className="meeting-success">Bạn có thể theo dõi yêu cầu này trong Lịch hẹn của tôi.</p>}
      {state?.booked&&<ButtonLink to="/" secondary>Quay về trang chủ</ButtonLink>}
      <section className="paper booking-sheet stack">
        <div className="section-row"><h2>{item.teacher}</h2><span className="appointment-state">{stateLabel(item)}</span></div>
        <p><CalendarDays size={16} aria-hidden="true"/> {dateLabel(item.date)} · {period(item)}</p>
        {item.startsAt&&item.endsAt&&<p><Clock3 size={16} aria-hidden="true"/> {Math.round((Date.parse(item.endsAt)-Date.parse(item.startsAt))/60000)} phút · {item.type}</p>}
        {item.status==='confirmed'&&item.startsAt&&future(item)&&<p className="muted">Cuộc hẹn bắt đầu {remaining(item.startsAt)}.</p>}
        {item.location&&<p>Địa điểm {item.location}</p>}
        {item.meetingUrl&&<a className="text-link" target="_blank" rel="noopener noreferrer" href={item.meetingUrl}>Tham gia cuộc trao đổi</a>}
        {item.note&&<p className="preserve-text">{item.note}</p>}
        {data.proposal&&<div className="booking-empty stack"><strong>Đề xuất đổi lịch</strong><p>{stamp.format(new Date(data.proposal.startsAt))} · {period(data.proposal)}</p>
          {data.proposal.message&&<p className="preserve-text">{data.proposal.message}</p>}
          {active&&data.proposal.initiatedBy!==peer&&<div className="actions">
            <button className="button primary" disabled={busy} onClick={()=>void send({action:'accept',proposalId:data.proposal!.id})}>Chấp nhận giờ mới</button>
            <button className="button secondary" disabled={busy} onClick={()=>void send({action:'decline',proposalId:data.proposal!.id})}>Từ chối giờ mới</button>
          </div>}
        </div>}
        <div className="actions">
          {studio&&active&&item.status==='pending'&&<><button className="button primary" disabled={busy} onClick={()=>void send('confirmed')}>Xác nhận</button>
            <button className="button secondary" disabled={busy} onClick={()=>{setError('');setDecisionNote('');setConfirm('reject')}}>Từ chối yêu cầu</button></>}
          {active&&(studio?<button className="button secondary" onClick={()=>setProposing(value=>!value)}>Đề xuất giờ khác</button>:
            !reschedule&&<ButtonLink to={'/appointments/'+item.id+'/reschedule'} secondary>Đổi lịch</ButtonLink>)}
          {active&&<button className="button secondary" onClick={()=>{setError('');setDecisionNote('');setConfirm('cancel')}}>Hủy cuộc hẹn</button>}
          {item.status==='confirmed'&&<button className="button secondary" onClick={()=>downloadMeeting(item)}>Tải lịch cá nhân (.ics)</button>}
          {studio&&!future(item)&&(item.status==='confirmed'||item.status==='in_progress')&&<>
            {item.status==='confirmed'&&<button className="button secondary" disabled={busy} onClick={()=>void send({action:'start'})}>Bắt đầu</button>}
            <button className="button secondary" disabled={busy} onClick={()=>void send({action:'complete'})}>Hoàn thành</button>
            <button className="button secondary" disabled={busy} onClick={()=>void send({action:'no_show'})}>Không tham dự</button></>}
        </div>
        {item.status==='confirmed'&&<small className="muted">Tệp lịch có thể đồng bộ sang ứng dụng lịch của bạn. Khi cuộc hẹn thay đổi, hãy cập nhật lịch cá nhân.</small>}
        {studio&&active&&<form className="actions" onSubmit={e=>{e.preventDefault();const values=new FormData(e.currentTarget);void send(item.type==='Trao đổi trực tuyến'?{action:'details',meetingUrl:String(values.get('meetingUrl')??'')||null}:{action:'details',location:String(values.get('location')??'')})}}>
          {item.type==='Trao đổi trực tuyến'?<label className="field">Đường dẫn tham gia<input type="url" name="meetingUrl" defaultValue={item.meetingUrl}/></label>:
            <label className="field">Địa điểm<input name="location" maxLength={200} defaultValue={item.location}/></label>}
          <button className="button secondary" disabled={busy}>Lưu thông tin</button>
        </form>}
      </section>
      {proposing&&active&&<section className="paper booking-sheet stack"><h2>Chọn khung giờ mới</h2>
        <p>Lịch cũ được giữ tới khi đề xuất được chấp nhận và giờ mới còn trống.</p>
        <SlotPicker teacherId={item.teacherId} type={item.type} windowDays={60} studio={studio} exclude={item.slotId} selection={slot} choose={setSlot}/>
        <label className="field">Lời nhắn (tùy chọn)<textarea rows={3} value={note} maxLength={500} onChange={e=>setNote(e.target.value)}/></label>
        <button className="button primary" disabled={!slot||busy} onClick={()=>slot&&void send({action:'propose',slotId:slot.id,message:note})}>Gửi đề xuất</button>
      </section>}
      <section className="paper booking-sheet stack"><h2>Lịch sử cuộc hẹn</h2>
        <ol className="meeting-history">{data.history.map((event,index)=><li key={index}><strong>{events[event.status]??event.status}</strong> · {stamp.format(new Date(event.createdAt))}
          {event.startsAt&&<p>Giờ hẹn {stamp.format(new Date(event.startsAt))} · {period(event)}</p>}
          {event.message&&<p className="preserve-text">{event.message}</p>}</li>)}</ol>
      </section>
    </>}
    {feedback&&<p role="status">{feedback}</p>}
    {confirm&&<Dialog title={confirm==='cancel'?'Hủy cuộc hẹn?':'Từ chối yêu cầu?'} onClose={()=>{if(!busy)setConfirm(undefined)}}>
      {confirm==='cancel'&&<p>Bạn vẫn có thể đặt một cuộc hẹn khác khi cần.</p>}
      <label className="field">Lời nhắn (tùy chọn)<textarea value={decisionNote} onChange={e=>setDecisionNote(e.target.value)} maxLength={500} rows={3}/></label>
      {error&&<p role="alert">{error}</p>}
      <div className="actions"><button className="button secondary" disabled={busy} onClick={()=>setConfirm(undefined)}>Quay lại</button>
        <button className="button primary" disabled={busy} onClick={()=>void send(confirm==='cancel'?'canceled':{action:'reject',message:decisionNote})}>{confirm==='cancel'?'Hủy cuộc hẹn':'Từ chối yêu cầu'}</button></div>
    </Dialog>}
  </div>
  return studio?content:<div className="wrap inner-page">{content}</div>
}
