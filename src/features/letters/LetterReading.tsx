import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Feather, Mail, Sprout } from 'lucide-react'
import { useDemo } from '../../app/demoStore'
import { liveConsultation } from '../../app/consultationApi'
import { Breadcrumb, ButtonLink, StatusLabel } from '../../components/ui'
import { dateLabel, teacherName, timeLabel, type Message, type SupportCase } from '../../data/demo'
import { useMotionPreference } from '../../motion/preference'
import { duration } from '../../motion/tokens'
import { ReplyComposer } from './ReplyComposer'
import { PostCounselingMood } from './PostCounselingMood'
import { BotanicalStamp, EnvelopeIllustration, LettersStillLife } from './Stationery'
import { currentLetter, letterAppearance, type EnvelopeVariant } from './letterData'
import { PrivacyDisclosure } from '../privacy/PrivacyDisclosure'
import { InteractiveCard } from '../support-toolkit/SupportToolkit'

const openedEnvelopes = new Set<string>()

function EnvelopeOpening({item, fromEnvelope}: {item: SupportCase; fromEnvelope: boolean}) {
  const {level} = useMotionPreference()
  const {variant, state} = letterAppearance(item)
  const [opening, setOpening] = useState(() => fromEnvelope && level === 'full' && !openedEnvelopes.has(item.id))
  const [skipFocused, setSkipFocused] = useState(false)
  useEffect(() => {
    if (!opening) return
    openedEnvelopes.add(item.id)
    const timer = window.setTimeout(() => setOpening(false), duration.cinematic * 1000)
    return () => window.clearTimeout(timer)
  }, [item.id, opening])
  const playing = opening && level === 'full'
  return <div className="bl-opening">
    <EnvelopeIllustration variant={variant} state={state} opening={playing}/>
    {(playing || skipFocused) && level === 'full' && <button type="button" className="bl-skip" onFocus={() => setSkipFocused(true)} onBlur={() => setSkipFocused(false)} onClick={event => {
      event.currentTarget.closest('article')?.querySelector('h1')?.focus({preventScroll: true})
      setOpening(false)
    }}>Bỏ qua hiệu ứng</button>}
  </div>
}

function LetterStamp({variant}: {variant: EnvelopeVariant}) {
  return <svg className={'bl-paper-stamp bl-variant-' + variant} viewBox="0 0 46 54" aria-hidden="true" focusable="false"><BotanicalStamp variant={variant} transform="translate(4 3) rotate(5 19 23)"/></svg>
}

function MessageDate({message}: {message: Message}) {
  return <time dateTime={message.createdAt}>{dateLabel(message.createdAt)} · {timeLabel(message.createdAt)}</time>
}

function LetterContent({message}: {message: Message}) {
  const {consultation}=useDemo()
  if (message.supportCard) return <InteractiveCard message={message} saved={consultation.reload}/>
  return <p className="bl-letter-content">{message.content}</p>
}

function CorrespondenceTimeline({messages, newMessageId}: {messages: Message[]; newMessageId?: string}) {
  return <ol className="bl-timeline">{messages.map(message => {
    const teacher = message.senderRole === 'teacher'
    return <li key={message.id} className={'bl-correspondence bl-correspondence--' + message.senderRole + (message.id === newMessageId ? ' bl-correspondence--new' : '')}>
      {teacher ? <Feather className="bl-timeline-icon" size={15} aria-hidden="true"/> : <Sprout className="bl-timeline-icon" size={15} aria-hidden="true"/>}
      <div className="bl-correspondence-head"><div><strong>{teacher ? message.senderName ?? teacherName : 'Lời nhắn của bạn'}</strong>{teacher && <small>Lời hồi âm</small>}</div>
        <div><MessageDate message={message}/>{message.readAt && <small>Đã đọc</small>}</div>
      </div>
      <LetterContent message={message}/>
    </li>
  })}</ol>
}

export function LetterReading({item, fromEnvelope}: {item: SupportCase; fromEnvelope: boolean}) {
  const {readCase,consultation} = useDemo()
  const [readingAnchor, setReadingAnchor] = useState<string>()
  const featured = item.messages.find(message => message.id === readingAnchor) ?? currentLetter(item.messages)
  const index = featured ? item.messages.indexOf(featured) : -1
  const earlier = item.messages.slice(0, Math.max(index, 0))
  const later = item.messages.slice(index + 1)
  const teacherLetter = featured?.senderRole === 'teacher'
  const {variant} = letterAppearance(item)
  const previousCount = useRef(item.messages.length)
  const [newMessageId, setNewMessageId] = useState<string>()
  const lastRead = useRef('')

  useEffect(() => {
    if (featured?.senderRole === 'teacher' && !featured.readAt && lastRead.current !== featured.id) {
      const messageId = featured.id
      lastRead.current = messageId
      void readCase(item.id,messageId).catch(() => {if (lastRead.current === messageId) lastRead.current = ''})
    }
  }, [featured, item.id, item.unread, readCase])
  useEffect(() => {
    if (item.messages.length > previousCount.current) {
      const latest = item.messages.at(-1)
      if (latest?.senderRole === 'student') setNewMessageId(latest.id)
    }
    previousCount.current = item.messages.length
  }, [item.messages])

  return <div className="bl-page bl-reading"><div className="wrap bl-reader-wrap">
    <Breadcrumb items={[{label: 'Hộp thư cảm xúc', to: '/inbox'}, {label: item.id}]}/>
    <article className="bl-letter-paper bl-paper-grain" aria-labelledby="bl-letter-title">
      <header className="bl-letter-heading">
        <div className="bl-letter-brand"><span>ECHORICAL</span><small>Letters from the Garden</small></div>
        <EnvelopeOpening item={item} fromEnvelope={fromEnvelope}/>
        <div className="bl-letter-id"><span>Mã hồ sơ {item.id}</span><StatusLabel status={item.status}/></div>
        <h1 id="bl-letter-title" tabIndex={-1}>{item.topic}</h1>
      </header>
      {featured ? <>
        <div className="bl-letter-byline">
          <div>
            <p className="bl-kicker">{teacherLetter ? 'Lời hồi âm từ phòng tư vấn' : 'Lời nhắn của bạn'}</p>
            {teacherLetter ? <><strong>{featured.senderName ?? teacherName}</strong><p>Giáo viên tâm lý học đường</p></> : <p>Hồ sơ đang chờ hồi âm.</p>}
          </div>
          <div className="bl-letter-dated"><MessageDate message={featured}/>{featured.readAt && <small>Đã đọc</small>}<LetterStamp variant={variant}/></div>
        </div>
        <div key={featured.id} className={featured.id === newMessageId ? 'bl-correspondence--new' : undefined}><LetterContent message={featured}/></div>
      </> : <div className="bl-waiting"><Mail size={22} strokeWidth={1.4} aria-hidden="true"/>
        <h2>Lá thư đang chờ hồi âm.</h2><p>Hồ sơ này chưa có hồi âm. Bạn có thể viết thêm nếu muốn.</p>
        <time dateTime={item.createdAt}>Ngày gửi {dateLabel(item.createdAt)}</time>
      </div>}
    </article>
    <PostCounselingMood item={item} delayMs={fromEnvelope ? duration.cinematic * 1000 + 180 : 350}/>
    {item.answers.length>0&&<details className="bl-history">
      <summary><span>Chia sẻ ban đầu</span><ChevronDown size={20} aria-hidden="true"/></summary>
      <dl className="answer-list">{item.answers.map(answer=><div key={answer.label}>
        <dt>{answer.label}</dt><dd className="preserve-text">{answer.text}</dd>
      </div>)}</dl>
    </details>}
    {earlier.length > 0 && <details className="bl-history" onToggle={event => {
      if (event.currentTarget.open) setReadingAnchor(previous => previous ?? featured?.id)
      else setReadingAnchor(undefined)
    }}>
      <summary><span>Những lá thư trước <small>{earlier.length} lá thư</small></span><ChevronDown size={20} aria-hidden="true"/></summary>
      <CorrespondenceTimeline messages={earlier}/>
    </details>}
    {later.length > 0 && <section className="bl-followups"><h2>Thư gửi sau đó</h2><CorrespondenceTimeline messages={later} newMessageId={newMessageId}/></section>}
    <ReplyComposer caseId={item.id}/>
    <PrivacyDisclosure caseId={item.id} current={item.privacy} onSave={consultation.reload}/>
  </div></div>
}

export function InboxError() {
  return <div className="bl-page"><div className="wrap bl-reader-wrap">
    <Breadcrumb items={[{label: 'Hộp thư cảm xúc', to: '/inbox'}, {label: 'Thư chưa tìm thấy'}]}/>
    <div className="bl-empty"><LettersStillLife empty/><div><h1>Lá thư này chưa thể được mở.</h1>
      <p>Hãy mở hộp thư trên trình duyệt đã gửi hồ sơ. Nếu muốn chia sẻ điều mới, bạn có thể mở Lọ 1.</p>
      <div className="actions"><ButtonLink to="/inbox" secondary>Quay về hộp thư</ButtonLink>{liveConsultation && <ButtonLink to="/jars/dieu-chua-kip-noi">Mở Lọ 1</ButtonLink>}</div></div></div>
  </div></div>
}
