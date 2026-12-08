import { useRef, useState, type FormEvent } from 'react'
import { Leaf } from 'lucide-react'
import { actionError, api } from '../../app/consultationApi'
import { useEchoFeature } from '../../app/echoFeatures'
import { TextLink } from '../../components/ui'
import { dateLabel, timeLabel, type Message } from '../../data/demo'
import { cardTitles, type CardAnswers, type CardKind } from './cards'

const links: Partial<Record<CardKind,string>> = {
  breathing:'/moonlit-support/breathing',grounding:'/moonlit-support/grounding',
  reflection:'/moonlit-support/reflection',resources:'/support',appointment:'/appointments',
}
const goals={listen:'Được lắng nghe',advice:'Nhận lời khuyên',next_step:'Chọn một bước tiếp theo'}

export function Toolkit({caseId,sent}: {caseId:string;sent:()=>void}) {
  const enabled=useEchoFeature('supportToolkit')
  const exercises=useEchoFeature('moonlitExercises')
  const reflections=useEchoFeature('reflectionLab')
  const [query,setQuery]=useState('')
  const [selected,setSelected]=useState<CardKind>()
  const [error,setError]=useState('')
  const [feedback,setFeedback]=useState('')
  const [busy,setBusy]=useState(false)
  const key=useRef('')
  if (!enabled) return null
  const allowed=(Object.keys(cardTitles) as CardKind[]).filter(kind=>
    (kind.startsWith('assessment_') ? reflections : ['breathing','grounding','reflection'].includes(kind) ? exercises : true)
    && cardTitles[kind].toLowerCase().includes(query.trim().toLowerCase()))
  async function send() {
    if (!selected || busy) return
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      await api('/cases/'+encodeURIComponent(caseId)+'/support-cards','POST',{kind:selected,key:key.current||=crypto.randomUUID()})
      setSelected(undefined)
      setFeedback('Đã gửi thẻ hỗ trợ.')
      sent()
    } catch (failure) {setError(actionError(failure))}
    finally {setBusy(false)}
  }
  return <details className="reply-templates">
    <summary><Leaf size={17} aria-hidden="true"/> Công cụ hỗ trợ</summary>
    <div className="stack">
      <label className="field">Tìm công cụ<input type="search" value={query} onChange={event=>setQuery(event.target.value)}/></label>
      <div className="actions">{allowed.map(kind=><button type="button" className="button secondary" key={kind} disabled={busy}
        aria-pressed={selected===kind} onClick={()=>{key.current='';setSelected(kind);setFeedback('')}}>{cardTitles[kind]}</button>)}</div>
      {selected&&<div className="stack"><h3>Xem trước thẻ</h3><p>{cardTitles[selected]}</p>
        <p>{links[selected]?'Học sinh có thể mở hoạt động hoặc bỏ qua.':'Học sinh có thể tự chọn câu trả lời hoặc bỏ qua.'}</p>
        <button type="button" className="button primary" disabled={busy} onClick={()=>void send()}>Gửi thẻ vào hồ sơ</button>
      </div>}
      {error&&<p role="alert">{error}</p>}{feedback&&<p role="status">{feedback}</p>}
    </div>
  </details>
}

function ChoiceScale({label,max,value,change}: {label:string;max:number;value?:number;change:(value?:number)=>void}) {
  return <label className="field">{label}<select value={value??''} onChange={event=>change(event.target.value?Number(event.target.value):undefined)}>
    <option value="">Bỏ qua câu này</option>{Array.from({length:max},(_,index)=><option key={index} value={index+1}>{index+1}</option>)}
  </select></label>
}

function YesNo({label,value,change}: {label:string;value?:boolean;change:(value?:boolean)=>void}) {
  return <label className="field">{label}<select value={value===undefined?'':String(value)} onChange={event=>change(event.target.value?event.target.value==='true':undefined)}>
    <option value="">Bỏ qua câu này</option><option value="true">Có</option><option value="false">Không</option>
  </select></label>
}

export function InteractiveCard({message,teacher=false,saved}: {message:Message;teacher?:boolean;saved?:()=>void}) {
  const toolkit=useEchoFeature('supportToolkit')
  const reflections=useEchoFeature('reflectionLab')
  const [answers,setAnswers]=useState<CardAnswers>({})
  const [skipped,setSkipped]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const kind=message.supportCard
  if (!kind) return null
  const response=message.cardResponse
  const link=links[kind]
  const applicable=toolkit&&(kind==='stress'||reflections)
  async function submit(event:FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/guest/cases/'+encodeURIComponent(message.caseId)+'/support-cards/'+message.id+'/response','PUT',answers)
      setSkipped(true)
      saved?.()
    } catch (failure) {setError(actionError(failure))}
    finally {setBusy(false)}
  }
  return <div className="stack">
    <h3>{cardTitles[kind]}</h3>
    {link && !teacher && <TextLink to={link}>Mở tài nguyên</TextLink>}
    {response&&<div className="stack">
      <time dateTime={response.createdAt}>{dateLabel(response.createdAt)} · {timeLabel(response.createdAt)}</time>
      <dl className="answer-list">
        {response.answers.stress!==undefined&&<><dt>Căng thẳng tự báo cáo</dt><dd>{response.answers.stress} / 10</dd></>}
        {response.answers.relief!==undefined&&<><dt>Mức nhẹ nhõm tự báo cáo</dt><dd>{response.answers.relief} / 5</dd></>}
        {response.answers.heard!==undefined&&<><dt>Cảm thấy được lắng nghe</dt><dd>{response.answers.heard?'Có':'Không'}</dd></>}
        {response.answers.continueLater!==undefined&&<><dt>Muốn trao đổi tiếp</dt><dd>{response.answers.continueLater?'Có':'Không'}</dd></>}
        {response.answers.goal&&<><dt>Mong muốn</dt><dd>{goals[response.answers.goal as keyof typeof goals]}</dd></>}
      </dl>
    </div>}
    {!link&&!response&&!teacher&&applicable&&!skipped&&<form className="stack" onSubmit={submit}>
      <p>Chỉ gửi những câu bạn muốn chia sẻ với giáo viên phụ trách.</p>
      <ChoiceScale label="Hiện tại bạn cảm nhận mức độ căng thẳng thế nào? (1 rất ít, 10 rất nhiều)" max={10} value={answers.stress}
        change={stress=>setAnswers({...answers,stress})}/>
      {kind==='assessment_before'&&<label className="field">Bạn mong muốn điều gì từ cuộc trao đổi?<select value={answers.goal??''}
        onChange={event=>setAnswers({...answers,goal:event.target.value||undefined})}>
        <option value="">Bỏ qua câu này</option>{Object.entries(goals).map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select></label>}
      {kind==='assessment_after'&&<>
        <ChoiceScale label="Bạn thấy nhẹ nhõm đến mức nào? (1 rất ít, 5 rất nhiều)" max={5} value={answers.relief} change={relief=>setAnswers({...answers,relief})}/>
        <YesNo label="Bạn có cảm thấy được lắng nghe không?" value={answers.heard} change={heard=>setAnswers({...answers,heard})}/>
        <YesNo label="Bạn có muốn tiếp tục trao đổi sau này không?" value={answers.continueLater} change={continueLater=>setAnswers({...answers,continueLater})}/>
      </>}
      <div className="actions">
        <button className="button primary" disabled={busy||!Object.values(answers).some(value=>value!==undefined)}>Gửi câu trả lời</button>
        <button className="button secondary" type="button" disabled={busy} onClick={()=>{setSkipped(true);setAnswers({})}}>Bỏ qua phiếu</button>
      </div>
      {error&&<p role="alert">{error}</p>}
    </form>}
  </div>
}
