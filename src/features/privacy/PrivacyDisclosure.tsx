import { useState, type FormEvent } from 'react'
import { actionError, api } from '../../app/consultationApi'
import { useEchoFeature } from '../../app/echoFeatures'

const labels = {grade:'Khối lớp',className:'Tên lớp',preferredName:'Tên muốn được gọi',fullName:'Họ và tên',contact:'Cách liên hệ'}
type Field = keyof typeof labels
export type Disclosure = {
  level: 1 | 2 | 3
  fields: Partial<Record<Field,string>>
  confirmedAt: string
  noticeVersion: string
}
const levels = {1:'Ẩn danh',2:'Chia sẻ thông tin lớp',3:'Chủ động chia sẻ danh tính'}
const fieldsByLevel: Record<Disclosure['level'], Field[]> = {
  1:['grade'], 2:['grade','className'], 3:['grade','className','preferredName','fullName','contact'],
}
const lengths = {grade:2,className:30,preferredName:80,fullName:100,contact:160}
const noticeVersion='echo-privacy-v1'
export type DisclosureInput = Omit<Disclosure,'confirmedAt'> & {confirmed:true}

function DisclosureFields({level,values,change}: {level:Disclosure['level'];values:Disclosure['fields'];change:(level:Disclosure['level'],values:Disclosure['fields'])=>void}) {
  return <>
    <label className="field">Cấp độ chia sẻ<select value={level} onChange={event => {
      const next=Number(event.target.value) as Disclosure['level']
      change(next,Object.fromEntries(fieldsByLevel[next].map(field=>[field,values[field]])))
    }}>{Object.entries(levels).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>
    {fieldsByLevel[level].map(field=><label className="field" key={field}>{labels[field]}
      {field==='grade' ? <select value={values.grade??''} onChange={event=>change(level,{...values,grade:event.target.value})}>
        <option value="">Không chia sẻ khối lớp</option>{[6,7,8,9,10,11,12].map(grade=><option key={grade}>{grade}</option>)}
      </select> : <input value={values[field]??''} maxLength={lengths[field]} onChange={event=>change(level,{...values,[field]:event.target.value})}/>}
    </label>)}
  </>
}

function validFields(level:Disclosure['level'],fields:Disclosure['fields']) {
  return level===1 || (level===2 ? Boolean(fields.grade||fields.className) : Boolean(fields.preferredName||fields.fullName||fields.contact))
}

function cleanFields(level:Disclosure['level'],values:Disclosure['fields']) {
  return Object.fromEntries(fieldsByLevel[level].filter(field=>values[field]?.trim()).map(field=>[field,values[field]!.trim()]))
}

export function SubmissionPrivacy({change}: {change:(value:DisclosureInput|null|undefined)=>void}) {
  const enabled=useEchoFeature('privacyLevels')
  const [editing,setEditing]=useState(false)
  const [confirmed,setConfirmed]=useState(false)
  const [level,setLevel]=useState<Disclosure['level']>(1)
  const [values,setValues]=useState<Disclosure['fields']>({})
  const fields=cleanFields(level,values)
  if (!enabled) return null
  return <fieldset className="field stack">
    <legend>Thông tin chia sẻ với giáo viên phụ trách</legend>
    <label className="choice"><input type="checkbox" checked={editing} onChange={event=>{
      const checked=event.target.checked
      setEditing(checked);setConfirmed(false);change(checked?null:undefined)
    }}/> Chọn cấp độ chia sẻ cho hồ sơ này</label>
    {editing&&<>
      <p>Khi dùng tùy chọn này, thông tin liên hệ chỉ lấy từ phần xem trước dưới đây. Họ tên, lớp hoặc chi tiết tự ghi trong lời tâm sự vẫn có thể giúp người đọc nhận ra bạn.</p>
      <DisclosureFields level={level} values={values} change={(next,fields)=>{
        setLevel(next);setValues(fields);setConfirmed(false);change(null)
      }}/>
      <h3>Xem trước thông tin nhận diện</h3>
      <DisclosureDetails level={level} fields={fields}/>
      {!validFields(level,fields)&&<p>Hãy điền ít nhất một trường phù hợp với cấp độ đã chọn.</p>}
      <label className="choice"><input type="checkbox" checked={confirmed} disabled={!validFields(level,fields)} onChange={event=>{
        const checked=event.target.checked
        setConfirmed(checked)
        change(checked?{level,fields,confirmed:true,noticeVersion}:null)
      }}/> Tôi đồng ý chia sẻ thông tin trên cùng nội dung hồ sơ.</label>
    </>}
  </fieldset>
}

export function DisclosureDetails({level,fields}: Pick<Disclosure,'level'|'fields'>) {
  return <dl className="answer-list"><dt>Cấp độ chia sẻ</dt><dd>{levels[level]}</dd>
    {fieldsByLevel[level].map(field => fields[field] && <div key={field}><dt>{labels[field]}</dt><dd>{fields[field]}</dd></div>)}
  </dl>
}

export function PrivacyDisclosure({caseId, current, onSave}: {caseId:string;current?:Disclosure;onSave?:()=>void}) {
  const enabled = useEchoFeature('privacyLevels')
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(current)
  const [level, setLevel] = useState<Disclosure['level']>(1)
  const [values, setValues] = useState<Disclosure['fields']>({})
  const [preview, setPreview] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [error, setError] = useState('')
  const selected = saved ?? current
  if (!enabled) return null
  const fields = cleanFields(level,values)
  function open() {
    setLevel(selected?.level ?? 1)
    setValues(selected?.fields ?? {})
    setFeedback('')
    setEditing(true)
  }
  async function submit(event:FormEvent) {
    event.preventDefault()
    if (!preview) {
      if (!validFields(level,fields)) {setError('Hãy điền ít nhất một trường phù hợp với cấp độ đã chọn.');return}
      setPreview(true); setError(''); return
    }
    if (!confirmed || busy) return
    setBusy(true)
    setError('')
    try {
      const disclosure = await api<Disclosure>('/guest/cases/'+encodeURIComponent(caseId)+'/privacy','PUT',
        {level,fields,confirmed,noticeVersion})
      setSaved(disclosure)
      setEditing(false)
      setPreview(false)
      setConfirmed(false)
      setFeedback('Đã lưu lựa chọn chia sẻ.')
      onSave?.()
    } catch (failure) {setError(actionError(failure))}
    finally {setBusy(false)}
  }
  return <section className="paper stack">
    <h2>Quyền riêng tư của {caseId}</h2>
    {!editing && <>
      {selected && <DisclosureDetails {...selected}/>}
      <button type="button" className="button secondary" onClick={open}>Chỉnh thông tin chia sẻ với giáo viên</button>
    </>}
    {editing && <form className="stack" onSubmit={submit}>
      <p>Thông tin lớp cùng với nội dung thư có thể giúp người đọc nhận ra bạn. Thay đổi lựa chọn chỉ áp dụng cho thông tin hiển thị từ lúc lưu. Nội dung thư và thông tin giáo viên đã đọc vẫn có thể được họ ghi nhớ.</p>
      {preview ? <>
        <h3>Thông tin giáo viên phụ trách có thể xem</h3>
        <DisclosureDetails level={level} fields={fields}/>
        <p>Giáo viên phụ trách tiếp tục xem được nội dung bạn chủ động gửi trong hồ sơ.</p>
        <label className="choice"><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/> Tôi đồng ý với thông tin hiển thị ở trên.</label>
      </> : <DisclosureFields level={level} values={values} change={(next,fields)=>{setLevel(next);setValues(fields)}}/>}
      <div className="actions">
        <button className="button primary" disabled={busy || (preview && !confirmed)}>{preview?'Xác nhận và lưu':'Xem trước'}</button>
        <button type="button" className="button secondary" disabled={busy} onClick={()=>{
          if (!preview) setEditing(false)
          setError('')
          setPreview(false)
          setConfirmed(false)
        }}>{preview?'Chỉnh sửa':'Hủy'}</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>}
    {feedback && <p role="status">{feedback}</p>}
  </section>
}
