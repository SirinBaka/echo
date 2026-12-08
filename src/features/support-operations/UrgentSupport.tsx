import { useRef, useState, type FormEvent } from 'react'
import { actionError, api, ensureGuestSession } from '../../app/consultationApi'
import { useEchoFeatureStatus } from '../../app/echoFeatures'
import { useConsultationSync } from '../../app/useConsultationSync'
import { Dialog, MotionSubmitIcon, PageHeading, TextLink } from '../../components/ui'
import { dateLabel, timeLabel } from '../../data/demo'
import { urgentTitle } from './SupportLinks'
import { urgentLabels, type UrgentStatus } from './urgentState'
import { SupportFeatureState } from './SupportFeatureState'
import './support-operations.css'

type Request={code:string;status:UrgentStatus;createdAt:string;acknowledgedAt?:string|null}

function UrgentSupportForm() {
  const [requests,setRequests]=useState<Request[]>()
  const [revision,setRevision]=useState(0)
  const [message,setMessage]=useState('')
  const [notice,setNotice]=useState('')
  const [error,setError]=useState('')
  const [syncError,setSyncError]=useState('')
  const [cancellation,setCancellation]=useState<Request>()
  const [busy,setBusy]=useState(false)
  const key=useRef('')
  const path='/guest/urgent-support'
  useConsultationSync({enabled:!busy,scope:path+revision,intervalMs:5000,read:()=>api<{requests:Request[]}>(path),
    receive:result=>{setRequests(result.requests);setSyncError('')},failed:failure=>setSyncError(actionError(failure))})
  async function submit(event:FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true);setError('');setNotice('')
    try {
      await ensureGuestSession()
      const result=await api<Request>(path,'POST',{key:key.current ||= crypto.randomUUID(),message})
      setRequests(prior=>[result,...(prior??[]).filter(item=>item.code!==result.code)])
      setNotice(`Đã lưu yêu cầu ${result.code}. Theo dõi xác nhận của giáo viên ở mục Yêu cầu đã gửi.`)
      setMessage('');key.current='';setRevision(value=>value+1)
    } catch (failure) {setError(actionError(failure))}
    finally {setBusy(false)}
  }
  async function cancel(code:string) {
    setBusy(true);setError('')
    try {
      await api(path+'/'+code,'PATCH',{status:'cancelled'})
      setRequests(prior=>prior?.map(item=>item.code===code?{...item,status:'cancelled'}:item))
      setNotice(`Đã hủy yêu cầu ${code}.`)
    }
    catch (failure) {setError(actionError(failure))}
    finally {setCancellation(undefined);setRevision(value=>value+1);setBusy(false)}
  }
  return <div className="stack support-operation">
    <aside className="paper stack urgent-guidance" aria-labelledby="urgent-help">
      <h2 id="urgent-help">Nếu bạn cần trợ giúp ngay</h2>
      <p>Giáo viên không trực 24/7. Nếu đang gặp nguy hiểm, hãy tìm ngay một người lớn đáng tin cậy ở gần bạn. ECHORICAL không phải dịch vụ cấp cứu.</p>
      <TextLink to="/support#support-options">Tìm trợ giúp ngay</TextLink>
    </aside>
    <section className="paper stack">
      <h2>Gửi yêu cầu để giáo viên ưu tiên xem xét</h2>
      <form className="stack" onSubmit={submit} aria-busy={busy}>
        <label className="field">Lời nhắn tùy chọn<textarea rows={3} maxLength={1200} value={message} disabled={busy} onChange={event=>{setMessage(event.target.value);key.current=''}}/></label>
        <button className="button primary motion-submit" type="submit" aria-busy={busy} disabled={busy}>{busy?'Đang xử lý…':'Gửi yêu cầu hỗ trợ gấp'}<MotionSubmitIcon pending={busy}/></button>
      </form>
      {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
    </section>
    <section className="paper stack" aria-labelledby="my-urgent"><h2 id="my-urgent">Yêu cầu đã gửi</h2>
      {syncError&&<div className="actions"><p role="alert">{syncError}</p><button type="button" className="button secondary" onClick={()=>setRevision(value=>value+1)}>Tải lại yêu cầu</button></div>}
      {!syncError&&!requests&&<p role="status" className="muted">Đang tải yêu cầu…</p>}
      {!syncError&&requests?.length===0&&<p className="muted">Bạn chưa gửi yêu cầu hỗ trợ gấp.</p>}
      {requests&&requests.length>0&&<ul className="support-operation-list urgent-requests">{requests.map(item=><li key={item.code}>
        <div className="support-item-heading"><strong>{item.code}</strong><span className="support-chip" data-urgent-status={item.status}>{urgentLabels[item.status]}</span></div>
        <small>Gửi {dateLabel(item.createdAt)} · {timeLabel(item.createdAt)}
          {item.acknowledgedAt&&<> · Tiếp nhận {dateLabel(item.acknowledgedAt)} {timeLabel(item.acknowledgedAt)}</>}</small>
        <div className="actions"><TextLink to={'/inbox/'+item.code}>Mở hồ sơ</TextLink>
          {['submitted','awaiting_review'].includes(item.status)&&<button type="button" className="button secondary" disabled={busy} onClick={()=>setCancellation(item)}>Hủy yêu cầu này</button>}
        </div>
      </li>)}</ul>}
    </section>
    {cancellation&&<Dialog title={`Hủy yêu cầu ${cancellation.code}?`} onClose={()=>{if(!busy)setCancellation(undefined)}}>
      <p>Yêu cầu này sẽ được đóng và giáo viên sẽ không nhận thêm lời nhắc tiếp nhận.</p>
      <div className="actions"><button type="button" className="button secondary" disabled={busy} onClick={()=>setCancellation(undefined)}>Giữ yêu cầu</button>
        <button type="button" className="button primary" disabled={busy} onClick={()=>void cancel(cancellation.code)}>{busy?'Đang hủy…':'Xác nhận hủy'}</button></div>
    </Dialog>}
  </div>
}

export default function UrgentPage() {
  const feature=useEchoFeatureStatus('urgentSupport')
  return <div className="wrap inner-page stack support-page urgent-page"><PageHeading title={urgentTitle}/>
    {feature==='enabled'?<UrgentSupportForm/>:<><SupportFeatureState status={feature}/><TextLink to="/support#support-options">Thông tin trợ giúp</TextLink></>}
  </div>
}
