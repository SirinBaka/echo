import { useRef, useState, type FormEvent } from 'react'
import { actionError, api } from '../../app/consultationApi'
import { useEchoFeature } from '../../app/echoFeatures'
import { useConsultationSync } from '../../app/useConsultationSync'
import { dateLabel } from '../../data/demo'

const reasons={specialist:'Cần hỗ trợ chuyên môn thêm',follow_up:'Cần tiếp tục theo dõi',coordination:'Cần phối hợp hỗ trợ'}
const states={drafted:'Bản đề xuất',pending_approval:'Chờ phê duyệt',cancelled:'Đã hủy'}
type Status=keyof typeof states
type Reason=keyof typeof reasons
type Result={
  destinations:{id:string;label:string}[]
  requests:{id:string;destinationLabel:string;reason:Reason;status:Status;createdAt:string}[]
}
export function ReferralPanel({caseId}: {caseId:string}) {
  const enabled=useEchoFeature('referrals')
  const [open,setOpen]=useState(false)
  const [data,setData]=useState<Result>()
  const [destination,setDestination]=useState('')
  const [reason,setReason]=useState<Reason>('specialist')
  const [preview,setPreview]=useState(false)
  const [confirmed,setConfirmed]=useState(false)
  const [revision,setRevision]=useState(0)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const key=useRef('')
  const path='/cases/'+encodeURIComponent(caseId)+'/referrals'
  useConsultationSync({enabled:enabled&&open,scope:path+revision,intervalMs:15000,
    read:()=>api<Result>(path),receive:setData,failed:failure=>setError(actionError(failure))})
  if (!enabled) return null
  async function run(work:()=>Promise<unknown>) {
    setBusy(true);setError('')
    try {await work();setRevision(value=>value+1)}
    catch (failure) {setError(actionError(failure))}
    finally {setBusy(false)}
  }
  function submit(event:FormEvent) {
    event.preventDefault()
    if (!preview) {setPreview(true);return}
    if (!confirmed) return
    void run(async()=>{
      await api(path,'POST',{destination,reason,confirmed,key:key.current||=crypto.randomUUID()})
      setDestination('');setPreview(false);setConfirmed(false);key.current=''
    })
  }
  return <section className="paper stack">
    <h2>Đề xuất chuyển tuyến</h2>
    <p>Studio lưu đề xuất nội bộ để chờ nhà trường xử lý. Người tiếp nhận chưa được gửi dữ liệu từ đây.</p>
    <button className="button secondary" type="button" onClick={()=>setOpen(!open)}>{open?'Đóng đề xuất':'Mở đề xuất'}</button>
    {open&&data&&<>
      {data.destinations.length ? <form className="stack" onSubmit={submit}>
        {preview ? <>
          <h3>Xem trước bản đề xuất nội bộ</h3>
          <dl className="answer-list"><dt>Mã hồ sơ</dt><dd>{caseId}</dd><dt>Đơn vị dự kiến</dt><dd>{data.destinations.find(item=>item.id===destination)?.label}</dd><dt>Lý do</dt><dd>{reasons[reason]}</dd></dl>
          <label className="choice"><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/> Tôi xác nhận lưu đề xuất này trong Studio.</label>
        </> : <>
          <label className="field">Đơn vị đã xác minh<select value={destination} required onChange={event=>{setDestination(event.target.value);key.current=''}}>
            <option value="">Chọn đơn vị</option>{data.destinations.map(target=><option value={target.id} key={target.id}>{target.label}</option>)}
          </select></label>
          <label className="field">Lý do<select value={reason} onChange={event=>{setReason(event.target.value as Reason);key.current=''}}>
            {Object.entries(reasons).map(([value,label])=><option key={value} value={value}>{label}</option>)}
          </select></label>
        </>}
        <div className="actions"><button className="button primary" disabled={busy||(preview&&!confirmed)}>{preview?'Lưu đề xuất nội bộ':'Xem trước'}</button>
          {preview&&<button className="button secondary" type="button" disabled={busy} onClick={()=>{setPreview(false);setConfirmed(false)}}>Chỉnh sửa</button>}</div>
      </form> : <p>Chưa có nơi tiếp nhận được xác minh cho đơn vị.</p>}
      {data.requests.length>0&&<ul className="stack">{data.requests.map(item=><li key={item.id}>
        <p><strong>{item.destinationLabel}</strong> · {states[item.status]} · {dateLabel(item.createdAt)}</p>
        <p>{reasons[item.reason]}</p>
        <div className="actions">
          {item.status==='drafted'&&<button className="button secondary" type="button" disabled={busy}
            onClick={()=>void run(()=>api(path+'/'+item.id,'PATCH',{status:'pending_approval'}))}>Đánh dấu chờ phê duyệt</button>}
          {item.status!=='cancelled'&&<button className="button secondary" type="button" disabled={busy}
            onClick={()=>void run(()=>api(path+'/'+item.id,'PATCH',{status:'cancelled'}))}>Hủy đề xuất</button>}
        </div>
      </li>)}</ul>}
    </>}
    {open&&error&&<p role="alert">{error}</p>}
  </section>
}
