import { useState, type FormEvent } from 'react'
import { actionError, api } from '../../app/consultationApi'
import { useEchoFeature } from '../../app/echoFeatures'
import { useConsultationSync } from '../../app/useConsultationSync'
import { PageHeading, TextLink } from '../../components/ui'
import { dateLabel, timeLabel } from '../../data/demo'

const statusLabels = {
  awaiting_review:'Chờ xem xét',under_review:'Đang xem xét',reviewed:'Đã xem xét',
  action_required:'Cần hỗ trợ thêm',referred:'Đã chuyển tuyến theo quy trình của trường',resolved:'Đã hoàn tất xử lý',
}
const categoryLabels = {
  wellbeing:'Sức khỏe tinh thần',bullying:'Bạo lực học đường',threat:'Đe dọa',
  safety:'An toàn',urgent_review:'Cần ưu tiên xem xét',
}
type Status=keyof typeof statusLabels
const sources={letter:'Hồi âm',urgent:'Yêu cầu hỗ trợ gấp',submission:'Biểu mẫu hỗ trợ'}
type Flag={id:string;caseCode:string;status:Status;category:keyof typeof categoryLabels;ruleVersion:string;createdAt:string;
  source:keyof typeof sources;teacher:string}
type History={priorStatus:Status;status:Status;note:string;createdAt:string}

function Review({flag,updated}: {flag:Flag;updated:()=>void}) {
  const [status,setStatus]=useState(flag.status)
  const [note,setNote]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [history,setHistory]=useState<History[]>()
  async function save(event:FormEvent) {
    event.preventDefault()
    setBusy(true);setError('')
    try {
      await api('/teacher/safety/'+flag.id,'PATCH',{current:flag.status,status,note})
      setNote('')
      setHistory(undefined)
      updated()
    } catch (failure) {setError(actionError(failure))}
    finally {setBusy(false)}
  }
  async function showHistory() {
    if (history) {setHistory(undefined);return}
    try {setHistory((await api<{history:History[]}>('/teacher/safety/'+flag.id+'/history')).history)}
    catch (failure) {setError(actionError(failure))}
  }
  return <article className="paper stack">
    <div><h2>{categoryLabels[flag.category]} · {flag.caseCode}</h2>
      <p>{statusLabels[flag.status]} · {dateLabel(flag.createdAt)} · {timeLabel(flag.createdAt)}</p>
      <small>{sources[flag.source]} · {flag.teacher} · Quy tắc {flag.ruleVersion} · {Math.max(0,Math.floor((Date.now()-Date.parse(flag.createdAt))/60000))} phút từ lúc phát hiện</small></div>
    <TextLink to={'/teacher/cases/'+flag.caseCode}>Mở hồ sơ được phân công</TextLink>
    <details><summary>Cập nhật xem xét</summary>
      <form className="stack" onSubmit={save}>
        <label className="field">Trạng thái<select value={status} onChange={event=>setStatus(event.target.value as Status)}>
          {Object.entries(statusLabels).map(([key,label])=><option value={key} key={key}>{label}</option>)}
        </select></label>
        <label className="field">Ghi chú xử lý nội bộ<textarea rows={3} maxLength={800} value={note} onChange={event=>setNote(event.target.value)}/></label>
        <button className="button primary" disabled={busy || (status===flag.status&&!note.trim())}>Lưu xem xét</button>
      </form>
    </details>
    <button className="button secondary" type="button" onClick={()=>void showHistory()}>{history?'Ẩn lịch sử':'Xem lịch sử xử lý'}</button>
    {history&&(history.length ? <ul>{history.map((item,index)=><li key={item.createdAt+index}>
      <strong>{statusLabels[item.priorStatus]} → {statusLabels[item.status]}</strong> · {dateLabel(item.createdAt)} {timeLabel(item.createdAt)}
      {item.note&&<p className="preserve-text">{item.note}</p>}
    </li>)}</ul> : <p>Chưa có lần cập nhật.</p>)}
    {error&&<p role="alert">{error}</p>}
  </article>
}

export default function SafetyCenter() {
  const enabled=useEchoFeature('safetyCenter')
  const [result,setResult]=useState<{flags:Flag[];rulesConfigured:boolean}>()
  const [error,setError]=useState('')
  const [revision,setRevision]=useState(0)
  useConsultationSync({enabled,scope:'safety-center:'+revision,intervalMs:10000,
    read:()=>api<{flags:Flag[];rulesConfigured:boolean}>('/teacher/safety'),
    receive:data=>{setResult(data);setError('')},failed:failure=>setError(actionError(failure))})
  return <div className="stack">
    <PageHeading title="Điều phối an toàn" description="Xem xét các mục thuộc hồ sơ được phân công. Trạng thái hoàn tất ghi nhận việc xử lý đã xong."/>
    {error&&<p role="alert">{error}</p>}
    {result&&<>
      {!result.rulesConfigured&&<p>Chưa có bộ quy tắc được cấu hình cho tính năng này.</p>}
      {!result.flags.length&&<p>Chưa có mục nào trong phạm vi được phân công.</p>}
      {result.flags.map(flag=><Review key={flag.id+flag.status} flag={flag} updated={()=>setRevision(value=>value+1)}/>)}
    </>}
  </div>
}
