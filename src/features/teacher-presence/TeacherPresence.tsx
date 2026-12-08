import { useState, type FormEvent } from 'react'
import { actionError, api } from '../../app/consultationApi'
import { useEchoFeature } from '../../app/echoFeatures'
import { useConsultationSync } from '../../app/useConsultationSync'
import { TextLink } from '../../components/ui'
import './presence.css'

const options = {
  available:'Đang sẵn sàng trao đổi',
  busy:'Đang hỗ trợ học sinh',
  away:'Tạm vắng',
  offline:'Ngoài giờ hỗ trợ hoặc chưa kết nối',
  do_not_disturb:'Tạm ngừng tiếp nhận',
}
type Status = keyof typeof options
type Presence = {status:Status; nextAt:string|null}
type Window = {start:string;end:string}
type Schedule = {weekly:Window[][]; exceptions:{date:string;windows:Window[]}[]}
type TeacherPresence = Presence & {manual:Status;schedule:Schedule}
const dayNames=['Chủ nhật','Thứ hai','Thứ ba','Thứ tư','Thứ năm','Thứ sáu','Thứ bảy']
const formatter = new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',dateStyle:'medium',timeStyle:'short'})

function StatusLabel({status,nextAt}: Presence) {
  return <div className="presence-status" aria-live="polite" aria-atomic="true">
    <span data-presence={status}>{options[status]}</span>
    {status!=='available'&&nextAt&&<small>Khung giờ hỗ trợ tiếp theo: {formatter.format(new Date(nextAt))} (giờ Việt Nam)</small>}
  </div>
}

export function PublicPresence() {
  const enabled=useEchoFeature('teacherPresence')
  const moonlit=useEchoFeature('moonlitSupport')
  const [current,setCurrent]=useState<(Presence & {configured:boolean}) | null>(null)
  useConsultationSync({enabled,scope:'public-presence',intervalMs:5000,
    read:()=>api<Presence & {configured:boolean}>('/teacher-presence'),receive:setCurrent,failed:()=>setCurrent(null),
  })
  if (!enabled || !current?.configured) return null
  return <div className="stack">
    <StatusLabel {...current}/>
    {current.status!=='available'&&<div className="actions">
      <TextLink to="/jars/dieu-chua-kip-noi">Để lại lời nhắn</TextLink>
      {moonlit&&<TextLink to="/moonlit-support">Khoảng lặng ngoài giờ</TextLink>}
    </div>}
  </div>
}

export function usePresenceHeartbeat(signedIn:boolean) {
  const enabled=useEchoFeature('teacherPresence')
  useConsultationSync({enabled:enabled&&signedIn,scope:'teacher-presence-heartbeat',intervalMs:25000,
    read:()=>api<void>('/teacher/presence/heartbeat','POST'),receive:()=>{},
  })
}

function TimeWindows({windows,change}: {windows:Window[];change:(value:Window[])=>void}) {
  return <div className="stack">
    {windows.map(({start,end},index)=><div className="actions" key={index}>
      <label className="field">Bắt đầu<input type="time" required value={start} onChange={event=>change(windows.map((value,i)=>i===index?{...value,start:event.target.value}:value))}/></label>
      <label className="field">Kết thúc<input type="time" required value={end} onChange={event=>change(windows.map((value,i)=>i===index?{...value,end:event.target.value}:value))}/></label>
      <button type="button" className="button secondary" onClick={()=>change(windows.filter((_,i)=>i!==index))}>Xóa khung {index+1}</button>
    </div>)}
    {windows.length<6&&<button type="button" className="button secondary" onClick={()=>change([...windows,{start:'',end:''}])}>Thêm khung giờ</button>}
  </div>
}

function ScheduleForm({initial,saved}: {initial:Schedule;saved:()=>void}) {
  const [schedule,setSchedule]=useState(initial)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function submit(event:FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const sorted=(list:Window[])=>[...list].sort((a,b)=>a.start.localeCompare(b.start))
      await api('/teacher/presence/schedule','PUT',{
        weekly:schedule.weekly.map(sorted),
        exceptions:schedule.exceptions.map(item=>({...item,windows:sorted(item.windows)})),
      })
      saved()
    } catch (failure) {setError(actionError(failure))}
    finally {setBusy(false)}
  }
  return <form className="stack" onSubmit={submit}>
    <p>Giờ Việt Nam. Tách thành hai khung để đặt giờ nghỉ. Ngày ngoại lệ có thể để trống khung giờ để ghi nhận ngày nghỉ.</p>
    <div className="presence-schedule">{schedule.weekly.map((windows,index)=><fieldset className="field" key={index}>
      <legend>{dayNames[index]}</legend>
      <TimeWindows windows={windows} change={value=>setSchedule({...schedule,weekly:schedule.weekly.map((day,i)=>i===index?value:day)})}/>
    </fieldset>)}</div>
    <h3>Ngày nghỉ và khung giờ đặc biệt</h3>
    {schedule.exceptions.map((item,index)=><fieldset className="field" key={index}>
      <legend>Ngoại lệ {index+1}</legend>
      <label className="field">Ngày<input type="date" required value={item.date} onChange={event=>setSchedule({...schedule,exceptions:schedule.exceptions.map((row,i)=>i===index?{...row,date:event.target.value}:row)})}/></label>
      <TimeWindows windows={item.windows} change={windows=>setSchedule({...schedule,exceptions:schedule.exceptions.map((row,i)=>i===index?{...row,windows}:row)})}/>
      <button type="button" className="button secondary" onClick={()=>setSchedule({...schedule,exceptions:schedule.exceptions.filter((_,i)=>i!==index)})}>Xóa ngoại lệ</button>
    </fieldset>)}
    <div className="actions">
      {schedule.exceptions.length<45&&<button type="button" className="button secondary" onClick={()=>setSchedule({...schedule,exceptions:[...schedule.exceptions,{date:'',windows:[]}]})}>Thêm ngày ngoại lệ</button>}
      <button className="button primary" disabled={busy}>Lưu khung giờ hỗ trợ</button>
    </div>
    {error&&<p role="alert">{error}</p>}
  </form>
}

export function PresenceControl({withSchedule=false}: {withSchedule?:boolean}) {
  const enabled=useEchoFeature('teacherPresence')
  const [current,setCurrent]=useState<TeacherPresence>()
  const [choice,setChoice]=useState<Status>()
  const [editing,setEditing]=useState(false)
  const [feedback,setFeedback]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [revision,setRevision]=useState(0)
  const refresh=()=>setRevision(value=>value+1)
  useConsultationSync({enabled,scope:'studio-presence:'+revision,intervalMs:10000,
    read:()=>api<TeacherPresence>('/teacher/presence'),receive:setCurrent,
  })
  if (!enabled) return null
  async function submit(event:FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      await api('/teacher/presence','PUT',{status:choice??current?.manual??'offline'})
      setChoice(undefined)
      setFeedback('Đã cập nhật trạng thái.')
      refresh()
    } catch (failure) {setError(actionError(failure))}
    finally {setBusy(false)}
  }
  return <section className="paper stack">
    <h2>Trạng thái hỗ trợ</h2>
    {current ? <>
      <StatusLabel {...current}/>
      <form className="actions" onSubmit={submit}>
        <label className="field">Trạng thái đặt thủ công<select value={choice??current.manual} onChange={event=>setChoice(event.target.value as Status)}>
          {Object.entries(options).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></label>
        <button className="button secondary" disabled={busy}>Cập nhật</button>
      </form>
      {withSchedule && <><button type="button" className="button secondary" onClick={()=>setEditing(!editing)}>{editing?'Đóng cài đặt giờ':'Cài đặt giờ hỗ trợ'}</button>
        {editing&&<ScheduleForm initial={current.schedule} saved={()=>{setEditing(false);setFeedback('Đã lưu khung giờ.');refresh()}}/>}</>}
    </> : <p role="status">Chưa nhận được trạng thái.</p>}
    {error&&<p role="alert">{error}</p>}{feedback&&<p role="status">{feedback}</p>}
  </section>
}
