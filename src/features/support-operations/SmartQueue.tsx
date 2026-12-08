import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { actionError, api } from '../../app/consultationApi'
import { useEchoFeature, useEchoFeatureStatus } from '../../app/echoFeatures'
import { useConsultationSync } from '../../app/useConsultationSync'
import { useDemo } from '../../app/demoStore'
import { Dialog, PageHeading, TextLink } from '../../components/ui'
import { dateLabel, timeLabel } from '../../data/demo'
import { urgentLabels, type UrgentStatus } from './urgentState'
import { SupportFeatureState } from './SupportFeatureState'
import './support-operations.css'

const states={waiting:'Đang chờ',assigned:'Đã phân công',under_review:'Đang xem xét',
  in_progress:'Đang hỗ trợ',completed:'Đã xử lý mục',cancelled:'Đã hủy mục'}
const reasons={urgent:'Học sinh yêu cầu hỗ trợ gấp',manual:'Giáo viên đã điều chỉnh',safety:'Có cảnh báo cần xem xét',
  follow_up:'Đến mốc theo dõi',aging:'Đã chờ quá mốc điều phối',message:'Có lời nhắn chưa đọc',case:'Hồ sơ hỗ trợ'}
type Item={code:string;echoCode:string|null;teacher:string|null;topic:string;caseStatus:string;state:keyof typeof states;
  priority:number;manual:number|null;reason:keyof typeof reasons;waitingSince:string;followUpAt:string|null;
  urgentStatus:UrgentStatus|null;hasSafetyFlag:boolean}
type Counts={waiting:number;priority:number;urgent:number;safety:number}
type Data={items:Item[];counts:Counts}

function useQueue(query:string,enabled:boolean,scope:string) {
  const [result,setResult]=useState<{query:string;data?:Data;error?:string}>()
  const {consultation}=useDemo()
  useConsultationSync({enabled,scope:'smart-queue:'+scope+':'+consultation.revision,intervalMs:5000,
    read:()=>api<Data>('/teacher/smart-queue?'+query),receive:data=>setResult({query,data}),
    failed:failure=>setResult(previous=>({query,data:previous?.query===query?previous.data:undefined,error:actionError(failure)}))})
  const current=result?.query===query?result:undefined
  return {data:current?.data,error:current?.error,refresh:consultation.reload}
}

export function SupportOperationsOverview() {
  const enabled=useEchoFeature('smartQueue')
  const journey=useEchoFeature('journey')
  const {data}=useQueue('limit=1',enabled,'overview')
  if (!enabled&&!journey) return null
  return <section className="paper stack">
    <h2>Điều phối hỗ trợ</h2>
    {data&&<div className="support-queue-counts">
      <span>Hồ sơ chờ <strong>{data.counts.waiting}</strong></span>
      <span>Cần ưu tiên <strong>{data.counts.priority}</strong></span>
      <span>Cảnh báo cần xem xét <strong>{data.counts.safety}</strong></span>
      <span>Yêu cầu gấp chưa tiếp nhận <strong>{data.counts.urgent}</strong></span>
    </div>}
    <div className="actions">{enabled&&<TextLink to="/teacher/support-queue">Mở hàng đợi</TextLink>}
      {journey&&<TextLink to="/teacher/journeys">Hồ sơ đồng hành</TextLink>}
    </div>
  </section>
}

const urgentActions={awaiting_review:'Đưa vào xem xét',acknowledged:'Xác nhận tiếp nhận',in_progress:'Bắt đầu xử lý',closed:'Đóng yêu cầu'}
const nextUrgent: Partial<Record<UrgentStatus, Array<keyof typeof urgentActions>>>={
  submitted:['awaiting_review','acknowledged'],awaiting_review:['acknowledged'],
  acknowledged:['in_progress','closed'],in_progress:['closed'],
}
function QueueItem({item,refresh}: {item:Item;refresh:()=>void}) {
  const [priority,setPriority]=useState<string>()
  const [state,setState]=useState('')
  const [followUp,setFollowUp]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [feedback,setFeedback]=useState('')
  const [confirmClose,setConfirmClose]=useState(false)
  const path='/teacher/smart-queue/'+item.code
  const priorityValue=priority??item.manual?.toString()??''
  const changedPriority=priorityValue!==(item.manual?.toString()??'')
  const changedState=Boolean(state&&state!==item.state)
  const waited=Math.max(0,Math.floor((Date.now()-new Date(item.waitingSince).getTime())/60000))
  async function act(work:()=>Promise<unknown>,success:string) {
    setBusy(true);setError('');setFeedback('')
    try {await work();setFeedback(success);refresh();return true} catch (failure) {setError(actionError(failure));return false}
    finally {setBusy(false)}
  }
  function save(event:FormEvent) {
    event.preventDefault()
    if (!changedPriority&&!changedState&&!followUp) return
    void act(async()=>{
      await api(path,'PATCH',{
        ...(changedPriority?{priority:priorityValue===''?null:Number(priorityValue)}:{}),
        ...(changedState?{status:state}:{}),
        ...(followUp?{followUpAt:new Date(followUp).toISOString()}:{}),
      })
      setPriority(undefined);setState('');setFollowUp('')
    },'Đã lưu điều phối.')
  }
  function updateUrgent(status:keyof typeof urgentActions) {
    void act(()=>api('/teacher/urgent-support/'+item.code,'PATCH',{status}),urgentLabels[status]).then(()=>{
      if (status==='closed') setConfirmClose(false)
    })
  }
  return <li className="stack queue-item" data-priority={item.priority}>
    <div className="queue-heading"><TextLink to={'/teacher/cases/'+item.code}>{item.code} · {item.topic}</TextLink>
      <strong className="support-chip" data-priority={item.priority}>P{item.priority} · {states[item.state]}</strong>
    </div>
    <div className="support-item-meta">
      <span>{reasons[item.reason]}</span>
      <span>Chờ {waited>=60?Math.floor(waited/60)+' giờ '+waited%60+' phút':waited+' phút'}</span>
      <span>{item.teacher??'Chưa phân công'}</span>
      {item.followUpAt&&<span>Theo dõi {dateLabel(item.followUpAt)} {timeLabel(item.followUpAt)}</span>}
    </div>
    {(item.echoCode||item.hasSafetyFlag)&&<div className="actions">
      {item.echoCode&&<TextLink to={'/teacher/journeys/'+item.echoCode}>{item.echoCode}</TextLink>}
      {item.hasSafetyFlag&&<TextLink to="/teacher/safety">Xem hàng chờ cảnh báo</TextLink>}
    </div>}
    {item.urgentStatus&&<div className="actions"><span className="support-chip" data-urgent-status={item.urgentStatus}>{urgentLabels[item.urgentStatus]}</span>
      {(nextUrgent[item.urgentStatus]??[]).map(status=><button key={status} type="button" className="button secondary" disabled={busy}
        onClick={()=>status==='closed'?setConfirmClose(true):updateUrgent(status)}>
        {urgentActions[status]}
      </button>)}
    </div>}
    {!item.urgentStatus&&item.caseStatus==='pending'&&<div className="actions"><button type="button" className="button secondary" disabled={busy} onClick={()=>void act(()=>api(path+'/claim','POST'),'Đã tiếp nhận hồ sơ.')}>Tiếp nhận hồ sơ</button></div>}
    {item.teacher&&<details className="queue-editor"><summary>Điều chỉnh ưu tiên và theo dõi</summary><form className="stack" onSubmit={save} aria-busy={busy}>
      <div className="queue-fields">
        <label className="field">Mức ưu tiên<select value={priorityValue} onChange={event=>setPriority(event.target.value)}>
          <option value="">Theo quy tắc</option>{[0,1,2,3].map(value=><option key={value} value={value}>P{value}</option>)}</select></label>
        <label className="field">Trạng thái mục<select value={state} onChange={event=>setState(event.target.value)}>
          <option value="">Giữ {states[item.state].toLowerCase()}</option>
          {Object.entries(states).slice(2).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        <label className="field">Đặt mốc theo dõi mới<input type="datetime-local" value={followUp} onChange={event=>setFollowUp(event.target.value)}/></label>
      </div>
      <div className="actions"><button className="button primary" disabled={busy||(!changedPriority&&!changedState&&!followUp)}>Lưu điều phối</button>
        {item.followUpAt&&<button type="button" className="button secondary" disabled={busy}
          onClick={()=>void act(()=>api(path,'PATCH',{followUpAt:null}),'Đã xóa mốc theo dõi.')}>Xóa mốc theo dõi</button>}</div>
    </form></details>}
    {error&&<p role="alert">{error}</p>}
    {feedback&&<p role="status">{feedback}</p>}
    {confirmClose&&<Dialog title={`Đóng yêu cầu ${item.code}?`} onClose={()=>{if(!busy)setConfirmClose(false)}}>
      <p>Học sinh sẽ thấy yêu cầu đã đóng. Hồ sơ và thư trao đổi vẫn xem được theo quyền hiện tại.</p>
      <div className="actions"><button type="button" className="button secondary" disabled={busy} onClick={()=>setConfirmClose(false)}>Quay lại</button>
        <button type="button" className="button primary" disabled={busy} onClick={()=>updateUrgent('closed')}>Xác nhận đóng</button></div>
    </Dialog>}
  </li>
}

export default function SmartQueue() {
  const feature=useEchoFeatureStatus('smartQueue')
  const enabled=feature==='enabled'
  const [routeParams,setRouteParams]=useSearchParams()
  const [focusedOrder,setFocusedOrder]=useState<{query:string;codes:Map<string,number>}>()
  const search=(routeParams.get('q')??'').slice(0,80)
  const requestedPriority=routeParams.get('priority')??''
  const priority=/^[0-3]$/.test(requestedPriority)?requestedPriority:''
  const requestedStatus=routeParams.get('status')??''
  const status=Object.hasOwn(states,requestedStatus)?requestedStatus:''
  const filtered=Boolean(search||priority||status)
  function changeFilter(key:string,value:string) {
    const next=new URLSearchParams(routeParams)
    if (value) next.set(key,value)
    else next.delete(key)
    setRouteParams(next,{replace:true})
  }
  const params=new URLSearchParams({limit:'80'})
  if (search.trim()) params.set('q',search.trim())
  if (priority) params.set('priority',priority)
  if (status) params.set('status',status)
  const query=params.toString()
  const {data,error,refresh}=useQueue(query,enabled,query)
  const order=focusedOrder?.query===query?focusedOrder.codes:undefined
  const items=order&&data?[...data.items].sort((first,second)=>(order.get(first.code)??Number.MAX_SAFE_INTEGER)-
    (order.get(second.code)??Number.MAX_SAFE_INTEGER)):data?.items
  return <div className="stack support-operation">
    <PageHeading title="Điều phối hỗ trợ" description="Mức ưu tiên sắp xếp công việc giáo viên cần xử lý."/>
    <SupportFeatureState status={feature}/>
    {enabled&&<section className="paper stack">
      <div className="queue-fields">
        <label className="field">Tìm hồ sơ<input type="search" maxLength={80} value={search} onChange={event=>changeFilter('q',event.target.value)}/></label>
        <label className="field">Ưu tiên<select value={priority} onChange={event=>changeFilter('priority',event.target.value)}>
          <option value="">Tất cả</option>{[0,1,2,3].map(value=><option value={value} key={value}>P{value}</option>)}
        </select></label>
        <label className="field">Trạng thái<select value={status} onChange={event=>changeFilter('status',event.target.value)}>
          <option value="">Tất cả</option>{Object.entries(states).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></label>
      </div>
      <div className="actions">
        {data&&<p role="status">{data.items.length? `${data.items.length} hồ sơ đang hiển thị`:filtered?'Không có hồ sơ phù hợp với bộ lọc.':'Chưa có hồ sơ trong hàng đợi.'}</p>}
        {!data&&!error&&<p className="muted" role="status">Đang tải hàng đợi…</p>}
        {filtered&&<button type="button" className="button secondary" onClick={()=>setRouteParams({},{replace:true})}>Xóa bộ lọc</button>}
      </div>
      {!data&&!error&&<div className="motion-placeholder" aria-hidden="true"/>}
      {items&&items.length>0&&<ul className="support-operation-list queue-list" onFocusCapture={()=>{
        setFocusedOrder(previous=>previous?.query===query?previous:{query,codes:new Map(items.map((item,index)=>[item.code,index]))})
      }} onBlurCapture={event=>{
        if (!event.currentTarget.contains(event.relatedTarget)) setFocusedOrder(undefined)
      }}>{items.map(item=><QueueItem key={item.code} item={item} refresh={refresh}/>)}</ul>}
      {error&&<div className="actions"><p role="alert">{error}</p><button type="button" className="button secondary" onClick={refresh}>Tải lại hàng đợi</button></div>}
    </section>}
  </div>
}
