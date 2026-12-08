import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BellRing, LockKeyhole } from 'lucide-react'
import { useLocation, useParams } from 'react-router-dom'
import { useDemo } from '../app/demoStore'
import { liveConsultation } from '../app/consultationApi'
import { useConsultationDetail } from '../app/useConsultation'
import { LetterSkeleton } from '../features/letters/LetterSkeleton'
import { IdentityCard, RecoveryLink } from '../features/echo-identity/Identity'
import { JourneyLink, UrgentLink } from '../features/support-operations/SupportLinks'
import { UnreadReminder } from '../features/support-operations/UnreadReminder'
import { NotificationSettings, useNotifications } from '../features/notifications/NotificationProvider'
import { useStudentPin } from '../features/student-pin/StudentPinContext'
import { ButtonLink } from '../components/ui'
import { matches } from '../data/articles'
import { EmptyInbox, EnvelopeCollection, InboxEditorialHeader, InboxFilters, InboxOverview, type LetterFilter, type LetterLayout, type LetterSort } from '../features/letters/InboxCollection'
import { InboxError, LetterReading } from '../features/letters/LetterReading'
import { countUnreadLetters, lastLetterDate } from '../features/letters/letterData'

function PinProtected({reason, children}: {reason: string; children: ReactNode}) {
  const studentPin = useStudentPin()
  const [unlocked, setUnlocked] = useState(false)
  const prompted = useRef(false)
  const profile = studentPin?.profile ?? null
  const requestUnlock = studentPin?.requestUnlock

  useEffect(() => {
    if (!profile || unlocked || prompted.current || !requestUnlock) return
    prompted.current = true
    requestUnlock(reason, () => setUnlocked(true))
  }, [profile, unlocked, reason, requestUnlock])

  if (!profile || unlocked) return <>{children}</>
  return <div className="bl-page"><div className="wrap">
    <section className="paper pin-lock-gate" aria-label="Khu vực bảo vệ bằng mã PIN">
      <div className="pin-lock-icon" aria-hidden="true"><LockKeyhole size={26}/></div>
      <h1>Không gian riêng tư của {profile.name}</h1>
      <p>Vui lòng nhập mã PIN cá nhân để {reason}.</p>
      <div className="actions">
        <button type="button" className="button primary" onClick={() => requestUnlock?.(reason, () => setUnlocked(true))}>Nhập mã PIN</button>
        <ButtonLink to="/" secondary>Về trang chủ</ButtonLink>
      </div>
    </section>
  </div></div>
}

export function InboxPage() {
  return <PinProtected reason="mở hộp thư và xem thư phản hồi"><InboxContent/></PinProtected>
}

function InboxContent() {
  const {cases,consultation} = useDemo()
  const studentPin = useStudentPin()
  const {openPermissionPrompt, pushSubscribed, pushSupported} = useNotifications()
  const [filter, setFilter] = useState<LetterFilter>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<LetterSort>('latest')
  const [layout, setLayout] = useState<LetterLayout>('envelopes')
  const [showSettings, setShowSettings] = useState(false)
  const items = cases.filter(item => {
    const passes = filter === 'all' || (filter === 'unread' ? countUnreadLetters(item) > 0 : item.status === filter)
    return passes && (matches(item.id, query) || matches(item.topic, query))
  }).sort((a, b) => {
    const byDate = lastLetterDate(b).localeCompare(lastLetterDate(a)) || b.id.localeCompare(a.id, undefined, {numeric: true})
    return sort === 'latest' ? byDate : -byDate
  })

  return <div className="bl-page"><div className="wrap bl-wrap">
    <InboxEditorialHeader/>
    <InboxOverview items={cases}/>
    <div className="actions"><UrgentLink/><JourneyLink/></div>
    {liveConsultation && <div className="stack"><RecoveryLink/>{cases.length > 0 && <IdentityCard/>}</div>}
    <section className="bl-inbox-section" aria-labelledby="bl-collection-title">
      <div className="bl-section-title"><h2 id="bl-collection-title">Bộ sưu tập phong bì</h2><span role="status">{items.length} lá thư</span></div>
      {cases.length > 0 && <InboxFilters {...{filter, setFilter, query, setQuery, sort, setSort, layout, setLayout}}/>}
      {items.length ? <EnvelopeCollection items={items} layout={layout}/> :
        liveConsultation && !consultation.caseReady && !consultation.caseError ? <LetterSkeleton/> :
        <EmptyInbox hasCases={cases.length > 0} clear={() => {setFilter('all'); setQuery('')}}/>}
      {consultation.caseError && <p role="alert">{consultation.caseError} <button className="button secondary" onClick={consultation.reload}>Thử lại</button></p>}
    </section>
    {liveConsultation&&<div className="actions" style={{ marginTop: 18 }}>
      {pushSupported && !pushSubscribed && <button type="button" className="button secondary" onClick={openPermissionPrompt}><BellRing size={16} aria-hidden="true"/> Bật thông báo khi có hồi âm</button>}
      <button type="button" className="quiet-button" onClick={() => setShowSettings(v => !v)}>{showSettings ? 'Ẩn cài đặt thông báo' : 'Cài đặt thông báo'}</button>
      {studentPin?.profile && <button type="button" className="quiet-button" onClick={studentPin.openChangePin}>Đổi tên &amp; mã PIN</button>}
    </div>}
    {!liveConsultation && studentPin?.profile && <div className="actions" style={{ marginTop: 18 }}>
      <button type="button" className="quiet-button" onClick={studentPin.openChangePin}>Đổi tên &amp; mã PIN</button>
    </div>}
    {liveConsultation && showSettings && <div className="stack" style={{ marginTop: 14 }}><NotificationSettings/><UnreadReminder/></div>}
  </div></div>
}

export function ConversationPage() {
  const {id} = useParams()
  return <PinProtected key={id} reason="đọc nội dung thư phản hồi"><ConversationContent id={id}/></PinProtected>
}

function ConversationContent({id}: {id?: string}) {
  const {cases,consultation} = useDemo()
  const {state} = useLocation()
  const result=useConsultationDetail(id,liveConsultation,consultation.revision,consultation.checkSession,true)
  if (liveConsultation && !result) return <LetterSkeleton reading/>
  if (liveConsultation && result?.error && !result.missing) return <div className="wrap inner-page stack"><p role="alert">{result.error}</p><button className="button secondary" onClick={consultation.reload}>Thử lại</button></div>
  const item = liveConsultation ? result?.item : cases.find(entry => entry.id === id)
  return item ? <LetterReading key={item.id} item={item} fromEnvelope={state?.letterOpening === true}/> : <InboxError/>
}
