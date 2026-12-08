import { lazy, Suspense, useEffect, useState } from 'react'
import { Ear, Eye, Hand, Leaf, Moon, NotebookPen, Waves, Wind } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { useEchoFeature } from '../../app/echoFeatures'
import { ButtonLink, PageHeading, TextLink } from '../../components/ui'
import { PublishedResources } from './Resources'
import './moonlit-support.css'

const Sounds = lazy(()=>import('./Sounds'))
const activities = [
  {path:'breathing',title:'Thở theo nhịp riêng',icon:Wind},
  {path:'grounding',title:'Chú ý điều quanh mình',icon:Leaf},
  {path:'sounds',title:'Âm thanh khu vườn',icon:Waves},
  {path:'reflection',title:'Một lúc nhìn lại',icon:NotebookPen},
]
const steps = [
  {icon:Eye,text:'Quan sát 5 điều bạn có thể nhìn thấy.'},
  {icon:Hand,text:'Chú ý 4 điều bạn có thể cảm nhận.'},
  {icon:Ear,text:'Lắng nghe 3 âm thanh quanh bạn.'},
  {icon:Wind,text:'Nhận biết 2 mùi nếu phù hợp.'},
  {icon:Leaf,text:'Chú ý 1 vị hoặc một cảm nhận khác phù hợp.'},
]

function Breathing() {
  const [running,setRunning]=useState(false)
  const [elapsed,setElapsed]=useState(0)
  const [pace,setPace]=useState(4)
  const [duration,setDuration]=useState(60)
  useEffect(()=>{
    if (!running) return
    let start=performance.now()
    const tick=window.setInterval(()=>{
      const now=performance.now()
      if (document.hidden) {start=now;return}
      const seconds=Math.floor((now-start)/1000)
      if (seconds) {start+=seconds*1000;setElapsed(value=>Math.min(duration,value+seconds))}
    },150)
    return ()=>window.clearInterval(tick)
  },[running,duration])
  useEffect(()=>{
    if (elapsed>=duration) setRunning(false)
  },[elapsed,duration])
  const phase=elapsed%((pace+1)*2-1)<pace
  const active=running&&elapsed<duration
  return <div className="stack">
    <p>Hít vào và thở ra theo nhịp dễ chịu với bạn. Bạn có thể dừng bất cứ lúc nào.</p>
    <div className="moon-breath" data-phase={active?(phase?'in':'out'):undefined} style={{transitionDuration:active?(phase?pace:pace+1)+'s':undefined}} aria-hidden="true"><Leaf size={48} strokeWidth={1.2}/></div>
    <p className="moon-step-label" role="status">{active?(phase?'Hít vào nhẹ':'Thở ra chậm'):elapsed>=duration?'Đã kết thúc':elapsed?'Đang tạm dừng':'Sẵn sàng khi bạn muốn bắt đầu'}</p>
    <progress aria-label="Tiến độ bài tập" max={duration} value={elapsed}/>
    <p>{elapsed} / {duration} giây</p>
    <div className="actions">
      <label className="field">Nhịp hít vào<select disabled={active} value={pace} onChange={event=>{setPace(Number(event.target.value));setElapsed(0)}}>
        {[3,4,5].map(value=><option key={value} value={value}>{value} giây</option>)}</select></label>
      <label className="field">Thời lượng<select disabled={active} value={duration} onChange={event=>{setDuration(Number(event.target.value));setElapsed(0)}}>
        {[30,60,120].map(value=><option key={value} value={value}>{value} giây</option>)}</select></label>
    </div>
    <div className="actions">
      <button type="button" className="button primary" onClick={()=>{if(elapsed>=duration)setElapsed(0);setRunning(!active)}}>{active?'Tạm dừng':elapsed>0&&elapsed<duration?'Tiếp tục':'Bắt đầu'}</button>
      {(active||elapsed>0)&&<button type="button" className="button secondary" onClick={()=>{setRunning(false);setElapsed(0)}}>Kết thúc</button>}
    </div>
  </div>
}

function Grounding() {
  const [step,setStep]=useState(0)
  const current=steps[step]
  return <div className="stack">
    <progress aria-label="Bước đã đi qua" max={steps.length} value={step}/>
    {current ? <>
      <div key={step} className="moon-grounding-step">
        <current.icon size={48} strokeWidth={1.3} aria-hidden="true"/>
        <p role="status">Bước {step+1} / {steps.length}. {current.text}</p>
      </div>
      <div className="actions">
        {step>0&&<button type="button" className="button secondary" onClick={()=>setStep(step-1)}>Quay lại</button>}
        <button type="button" className="button primary" onClick={()=>setStep(step+1)}>Tiếp tục</button>
        <button type="button" className="button secondary" onClick={()=>setStep(step+1)}>Bỏ qua bước</button>
        <button type="button" className="button secondary" onClick={()=>setStep(steps.length)}>Kết thúc</button>
      </div>
    </> : <><p role="status">Bạn đã kết thúc hoạt động.</p><button className="button secondary" type="button" onClick={()=>setStep(0)}>Bắt đầu lại</button></>}
  </div>
}

function Reflection() {
  const [note,setNote]=useState('')
  return <div className="stack">
    <label className="field">Bạn muốn dành thêm thời gian cho điều gì hôm nay?
      <textarea rows={5} maxLength={1200} value={note} onChange={event=>setNote(event.target.value)}/>
    </label>
    <p>Ghi chú chỉ tồn tại trong trang này và sẽ biến mất khi bạn rời trang.</p>
    {note&&<button className="button secondary" type="button" onClick={()=>setNote('')}>Xóa ghi chú</button>}
  </div>
}

export function MoonlitLink() {
  return useEchoFeature('moonlitSupport') ? <TextLink to="/moonlit-support">Khoảng lặng ngoài giờ</TextLink> : null
}

export default function MoonlitSupport() {
  const enabled=useEchoFeature('moonlitSupport')
  const exercises=useEchoFeature('moonlitExercises')
  const {activity}=useParams()
  const [need,setNeed]=useState('')
  const selected=activities.find(entry=>entry.path===activity)
  if (!enabled) return <div className="wrap inner-page"><PageHeading title="Khoảng lặng ngoài giờ"/><TextLink to="/support">Thông tin hỗ trợ</TextLink></div>
  const suggestions=need==='stress'&&exercises ? activities.filter(entry=>entry.path==='breathing'||entry.path==='grounding') : []
  return <div className="moonlit-support"><div className="wrap inner-page stack">
    <div className="moonlit-banner"><Moon size={24} aria-hidden="true"/><PageHeading title={selected?.title??'Khoảng lặng ngoài giờ'} description={selected ? undefined : 'Dành chút thời gian cho mình, hoặc chọn cách liên hệ khi bạn muốn có người lắng nghe.'}/></div>
    <div className="actions">
      {activity&&<ButtonLink to="/moonlit-support" secondary>Thoát hoạt động</ButtonLink>}
      <ButtonLink to="/support#support-options" secondary>Tìm trợ giúp ngay</ButtonLink>
      <ButtonLink to="/jars/dieu-chua-kip-noi" secondary>Để lại lời nhắn</ButtonLink>
    </div>
    {selected ? <section className="moonlit-panel">
      {!exercises&&activity!=='sounds' ? <p>Hoạt động này chưa được mở.</p> :
        activity==='breathing'?<Breathing/>:activity==='grounding'?<Grounding/>:activity==='reflection'?<Reflection/>:
        <Suspense fallback={<p role="status">Đang mở âm thanh…</p>}><Sounds/></Suspense>}
    </section> : activity ? <p>Chưa có hoạt động ở địa chỉ này.</p> : <>
      <section className="moonlit-panel stack">
        <h2>Bạn cần gì lúc này?</h2>
        <div className="actions">
          {exercises&&<button type="button" className="button secondary" aria-pressed={need==='stress'} onClick={()=>setNeed('stress')}>Dành một phút bình tâm</button>}
          <button type="button" className="button secondary" aria-pressed={need==='listen'} onClick={()=>setNeed('listen')}>Tìm người lắng nghe</button>
        </div>
        {need==='listen'&&<div className="actions"><TextLink to="/jars/dieu-chua-kip-noi">Viết lời nhắn</TextLink><TextLink to="/appointments">Xem lịch hẹn</TextLink></div>}
        {suggestions.length>0&&<div className="actions">{suggestions.map(entry=><TextLink key={entry.path} to={'/moonlit-support/'+entry.path}>{entry.title}</TextLink>)}</div>}
      </section>
      <div className="moonlit-activities">{activities.filter(entry=>exercises||entry.path==='sounds').map(entry=><section className="moonlit-panel stack" key={entry.path}>
        <entry.icon size={24} aria-hidden="true"/><TextLink to={'/moonlit-support/'+entry.path}>{entry.title}</TextLink>
      </section>)}</div>
      <PublishedResources need={need}/>
    </>}
    <p>Giáo viên hỗ trợ theo khung giờ. Nếu cần trợ giúp ngay, hãy tìm người lớn đáng tin cậy ở gần bạn.</p>
  </div></div>
}
