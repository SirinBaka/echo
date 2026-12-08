import { useRef, useState, type FormEvent } from 'react'
import { Feather } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { useDemo } from '../app/demoStore'
import { actionError, liveConsultation } from '../app/consultationApi'
import { BotanicalCheckmark, GlassJar } from '../components/Botanical'
import { Breadcrumb, ButtonLink, DemoNotice, MotionSubmitIcon, PageHeading, TextLink } from '../components/ui'
import { jars, type EmotionJar, type Question } from '../data/jars'
import { JarCollection } from '../features/home/sections'
import { ScrollReveal } from '../components/MotionElements'
import { useSiteContent } from '../app/siteContent'
import { PostcardViewer } from '../features/Postcards'
import { NotFoundPage } from './InfoPages'
import { IdentityCard } from '../features/echo-identity/Identity'
import { SubmissionPrivacy, type DisclosureInput } from '../features/privacy/PrivacyDisclosure'

export function JarsPage() {
  return <div className="wrap inner-page"><Breadcrumb items={[{label: 'Lọ cảm xúc'}]}/>
    <PageHeading eyebrow="The little jars" title="Những chiếc lọ cảm xúc" description="Năm chiếc lọ, năm cách sẻ chia. Bạn có thể bắt đầu từ bất kỳ chiếc lọ nào."/>
    <JarCollection full/>
  </div>
}

export function QuestionField({question, value, change, error}: {question: Question; value: string; change: (value: string) => void; error?: string}) {
  const id = 'jar-' + question.key
  if (question.kind === 'radio') return <fieldset className="field"><legend>{question.label}</legend>{question.options?.map(option => <label className="choice" key={option}><input type="radio" name={id} checked={option === value} onChange={() => change(option)}/>{option}</label>)}</fieldset>
  if (question.kind === 'checkbox') return <label className="choice field"><input type="checkbox" checked={value === 'true'} onChange={event => change(String(event.target.checked))}/>{question.label}</label>
  const attributes = {
    id, value, onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => change(event.target.value),
    required: question.required, 'aria-invalid': Boolean(error), 'aria-describedby': error ? id + '-error' : undefined,
  }
  return <div className="field"><label htmlFor={id}>{question.label}{question.required && <span aria-hidden="true"> *</span>}</label>
    {question.kind === 'textarea' ? <textarea {...attributes} rows={5} placeholder={question.placeholder} maxLength={question.max}/> : question.kind === 'select' ? <select {...attributes}>{question.placeholder && <option value="">{question.placeholder}</option>}{question.options?.map(option => <option key={option}>{option}</option>)}</select> : <input {...attributes} placeholder={question.placeholder} autoComplete="off" maxLength={question.max}/>}
    {question.max && <small className="counter">{value.length} / {question.max}</small>}
    {error && <small className="field-error" id={id + '-error'}>{error}</small>}
  </div>
}

function JarForm({jar}: {jar: EmotionJar}) {
  const {createCase} = useDemo()
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(jar.questions.map(question => [question.key, question.initial ?? (question.kind === 'checkbox' ? 'false' : '')])))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [caseId, setCaseId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [failure, setFailure] = useState('')
  const [privacy, setPrivacy] = useState<DisclosureInput|null>()
  const requestKey = useRef('')
  const fields = jar.questions.filter(question => !question.showWhen || values[question.showWhen.key] === question.showWhen.value)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    if (privacy===null) {setFailure('Hãy xác nhận phần thông tin chia sẻ hoặc bỏ chọn cấp độ mới.');return}
    const invalid = fields.filter(question => question.required && !values[question.key]?.trim())
    setErrors(Object.fromEntries(invalid.map(question => [question.key, 'Bạn hãy điền hoặc chọn một giá trị cho mục này.'])))
    if (invalid.length) {
      requestAnimationFrame(() => document.getElementById('jar-' + invalid[0].key)?.focus())
      return
    }
    setSubmitting(true)
    setFailure('')
    const key = requestKey.current ||= crypto.randomUUID()
    try {
      setCaseId(await createCase({
        jarId: jar.id,
        topic: values.topic?.trim() || jar.name,
        anonymity: jar.id === 'talk' ? (values.anonymous === 'true' ? 'Ẩn danh' : 'Không chọn ẩn danh') : 'Không áp dụng',
        supportNeed: values.wish || values.person || jar.summary,
        answers: fields.map(question => ({label: question.label, text: question.kind === 'checkbox' ? (values[question.key] === 'true' ? 'Có' : 'Không') : values[question.key].trim()})).filter(answer => answer.text),
      }, values, key, privacy))
    } catch (error) {
      setFailure(actionError(error))
    } finally {setSubmitting(false)}
  }
  if (caseId) return <><div className="paper submission-success" role="status" tabIndex={-1} ref={node => {node?.focus()}}>
    <BotanicalCheckmark/><h2>Lời nhắn của bạn đã được ghi nhận.</h2><p>Mã tâm sự của bạn</p><strong>{caseId}</strong><p>Bạn có thể mở hộp thư để xem hồ sơ và hồi âm.</p>
    <div className="actions"><ButtonLink to="/inbox" arrow>Xem hộp thư</ButtonLink><ButtonLink secondary to="/">Quay về trang chủ</ButtonLink></div>
  </div>{liveConsultation && <IdentityCard caseId={caseId}/>}</>
  return <form className="paper jar-form stack" onSubmit={submit} noValidate>
    <div className="form-title"><Feather size={24}/><h2>Gửi một lời chia sẻ</h2></div>
    <DemoNotice>Giáo viên được phân quyền có thể đọc hồ sơ. Hãy dùng mục Thông tin hỗ trợ nếu bạn cần giúp ngay.</DemoNotice>
    <p className="required-note">Các mục có dấu * là bắt buộc.</p>
    {fields.map(question => <QuestionField key={question.key} question={question} value={values[question.key]} error={errors[question.key]} change={value => {requestKey.current=''; setValues(current => ({...current, [question.key]: value})); setErrors(current => ({...current, [question.key]: ''}))}}/>)}
    <SubmissionPrivacy change={value=>{requestKey.current='';setFailure('');setPrivacy(value)}}/>
    {jar.notice && <DemoNotice>{jar.notice}</DemoNotice>}
    {failure && <p className="field-error" role="alert">{failure}</p>}
    <div className="actions"><button type="submit" className="button primary jar-submit motion-submit" disabled={submitting} aria-busy={submitting}>{submitting ? 'Đang ghi nhận…' : 'Gửi chia sẻ'} <MotionSubmitIcon pending={submitting}/></button><ButtonLink secondary to="/jars">Để sau</ButtonLink></div>
  </form>
}

export function JarDetailPage() {
  const {community}=useSiteContent()
  const {slug} = useParams()
  const jar = jars.find(item => item.slug === slug || item.id === slug)
  if (!jar) return <NotFoundPage/>
  return <div className="wrap inner-page"><Breadcrumb items={[{label: 'Lọ cảm xúc', to: '/jars'}, {label: jar.name}]}/>
    <div className="jar-detail">
      <aside>
        <div className={'detail-illustration tint-' + jar.color}><GlassJar variant={jar.illustration} open/></div>
        <ScrollReveal><PageHeading eyebrow={'Lọ ' + String(jars.indexOf(jar) + 1).padStart(2, '0')} title={jar.name} description={jar.description}/></ScrollReveal>
        <p>{jar.id === 'talk' ? '“' + jar.intro + '”' : jar.intro}</p>
        <TextLink to="/privacy">Quyền riêng tư</TextLink>
      </aside>
      {jar.id === 'card' ? <PostcardViewer standalone key={jar.id}/> : <JarForm jar={jar} key={jar.id}/>}
    </div>
    {jar.id==='light'&&community.length>0&&<section className="paper stack"><h2>Những điều tích cực đã chia sẻ</h2>{community.map((item,i)=><p className="preserve-text" key={i}>{item.text}</p>)}</section>}
  </div>
}
