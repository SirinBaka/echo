import { useEffect, useState } from 'react'
import { ArrowLeft, PanelRight, Pin, PinOff } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useDemo } from '../../app/demoStore'
import { actionError, api, liveConsultation } from '../../app/consultationApi'
import { useConsultationDetail } from '../../app/useConsultation'
import { OverdueQueue, overdueCases } from '../../features/consultation/Overdue'
import { CaseBrief } from '../../features/case-brief/CaseBrief'
import { DisclosureDetails } from '../../features/privacy/PrivacyDisclosure'
import { ReferralPanel } from '../../features/referrals/ReferralPanel'
import { EmptyState, MotionPlaceholder, PageHeading, StatusLabel, StatusOptions, TextLink } from '../../components/ui'
import { matches } from '../../data/articles'
import { dateLabel, statuses, teacherName, timeLabel, todayKey, type CaseStatus, type SupportCase } from '../../data/demo'
import { Conversation } from '../../features/Conversation'
import { NotFoundPage } from '../InfoPages'

export function CaseTable({items}: {items: SupportCase[]}) {
  return items.length ? <table className="case-table"><thead><tr>{['Mã tâm sự', 'Chủ đề', 'Hình thức', 'Nhu cầu', 'Ngày gửi', 'Trạng thái', 'Hành động'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{items.map(item => <tr key={item.id}>
      <td data-label="Mã tâm sự">{item.id}{overdueCases([item]).length > 0 && <small className="case-waiting-tag">Quá 24 giờ</small>}</td><td data-label="Chủ đề">{item.topic}</td><td data-label="Hình thức">{item.anonymity}</td><td data-label="Nhu cầu">{item.supportNeed}</td><td data-label="Ngày gửi">{dateLabel(item.createdAt)}</td><td data-label="Trạng thái"><StatusLabel status={item.status}/></td><td data-label="Hành động"><Link className="text-link" to={'/teacher/cases/' + item.id} aria-label={'Xem hồ sơ ' + item.id}>Xem hồ sơ</Link></td>
    </tr>)}</tbody></table> : <EmptyState title="Không tìm thấy hồ sơ phù hợp."/>
}

export function TeacherCasesPage({messagesOnly = false}: {messagesOnly?: boolean}) {
  if (messagesOnly) return <TeacherInboxWorkspace/>
  return <TeacherCasesTable/>
}

function TeacherInboxWorkspace() {
  const {cases, consultation, updateCase} = useDemo()
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<'all' | 'unread' | 'pinned' | CaseStatus>('all')
  const [query, setQuery] = useState('')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [actionBusy, setActionBusy] = useState(false)
  const [actionMsg, setActionMsg] = useState('')
  const [previewId, setPreviewId] = useState('')
  const selectedId = params.get('case') ?? ''

  const rows = cases
    .filter(item => {
      if (filter === 'unread') return item.status === 'pending' || (item.unreadCount ?? 0) > 0 || item.unread
      if (filter === 'pinned') return Boolean(item.pinned)
      if (filter !== 'all') return item.status === filter
      return true
    })
    .filter(item => matches(item.id + ' ' + item.topic, query))
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt.localeCompare(a.updatedAt))

  const firstId = rows[0]?.id ?? ''
  const availablePreview = cases.some(item => item.id === previewId) ? previewId : ''
  const activeId = selectedId || availablePreview || firstId
  useEffect(() => {
    if (!selectedId && !availablePreview) setPreviewId(firstId)
  }, [selectedId, availablePreview, firstId])
  const detail = useConsultationDetail(activeId || undefined, liveConsultation && Boolean(activeId), consultation.revision, consultation.checkSession)
  const preview = cases.find(item => item.id === activeId)
  const activeItem = liveConsultation ? detail?.item ?? (detail?.error ? undefined : preview) : preview

  function selectCase(id: string) {
    const next = new URLSearchParams(params)
    if (id) next.set('case', id)
    else next.delete('case')
    setParams(next, { replace: true })
    setActionMsg('')
  }

  async function togglePin(item: SupportCase) {
    if (!liveConsultation || actionBusy) return
    setActionBusy(true)
    try {
      await api<void>(`/cases/${encodeURIComponent(item.id)}/pin`, item.pinned ? 'DELETE' : 'POST')
      consultation.reload()
    } catch (e) {
      setActionMsg(actionError(e))
    } finally {
      setActionBusy(false)
    }
  }

  async function quickStatus(item: SupportCase, nextStatus: CaseStatus) {
    if (actionBusy) return
    setActionBusy(true)
    setActionMsg('')
    try {
      await updateCase(item.id, nextStatus)
      setActionMsg(`Đã chuyển sang: ${statuses[nextStatus]}`)
    } catch (e) {
      setActionMsg(actionError(e))
    } finally {
      setActionBusy(false)
    }
  }

  const validNext = activeItem ? (allowedNext[activeItem.status] ?? []) : []

  return <div className="stack">
    <PageHeading eyebrow="ECHORICAL Studio" title="Hộp thư đến" description="Xử lý hồ sơ mới, phản hồi và theo dõi cuộc trò chuyện."/>
    <div className={'studio-split' + (selectedId ? ' studio-split--selected' : '')}>
      <section className="paper studio-split-list" aria-label="Danh sách hồ sơ" onKeyDown={event => {
        if (!rows.length) return
        const idx = rows.findIndex(r => r.id === activeId)
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          selectCase(rows[(idx + 1) % rows.length].id)
        } else if (event.key === 'ArrowUp') {
          event.preventDefault()
          selectCase(rows[(idx - 1 + rows.length) % rows.length].id)
        }
      }}>
        <input type="search" value={query} onChange={e => {setPreviewId('');setQuery(e.target.value)}} placeholder="Tìm mã hoặc chủ đề…" aria-label="Tìm trong hộp thư"/>
        <div className="filter-tabs" role="group" aria-label="Lọc hộp thư">
          {([['all', 'Tất cả'], ['unread', 'Chưa đọc'], ['pending', 'Chờ tiếp nhận'], ['supporting', 'Đang hỗ trợ'], ['responded', 'Đã phản hồi'], ['directMeetingRequired', 'Gặp trực tiếp'], ['pinned', 'Đã ghim']] as const).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => {setPreviewId('');setFilter(key)}}>{label}</button>
          ))}
        </div>
        {!rows.length ? <p className="muted">Chưa có hồ sơ phù hợp.</p> : <ul className="studio-split-items">
          {rows.map(c => {
            const unread = (c.unreadCount ?? 0) > 0 || c.unread
            return <li key={c.id}>
              <button type="button" className={'studio-split-item' + (c.id === activeId ? ' active' : '')} onClick={() => selectCase(c.id)}>
                <div className="section-row">
                  <strong>{c.id}{c.pinned && ' · Đã ghim'}</strong>
                  <StatusLabel status={c.status}/>
                </div>
                <span>{c.topic}</span>
                <small className="muted">
                  {dateLabel(c.updatedAt)} · {timeLabel(c.updatedAt)}
                  {unread && ` · ${(c.unreadCount ?? 1)} tin chưa đọc`}
                </small>
              </button>
            </li>
          })}
        </ul>}
      </section>

      <section className="studio-split-detail">
        {selectedId && <button type="button" className="button secondary studio-back-mobile" onClick={() => selectCase('')}>
          <ArrowLeft size={16} aria-hidden="true"/> Quay lại danh sách
        </button>}
        {!activeItem ? <div className="paper"><EmptyState title="Chọn một hồ sơ để xem và phản hồi."/></div> : <>
          <div className="paper stack">
            <div className="section-row">
              <div>
                <small className="muted">{activeItem.id} · {activeItem.anonymity} · {activeItem.supportNeed}</small>
                <h2 style={{ margin: '4px 0 0' }}>{activeItem.topic}</h2>
              </div>
              <div className="actions">
                <StatusLabel status={activeItem.status}/>
                {liveConsultation && <button type="button" className="button secondary" disabled={actionBusy} onClick={() => void togglePin(activeItem)}>
                  {activeItem.pinned ? <><PinOff size={15} aria-hidden="true"/> Bỏ ghim</> : <><Pin size={15} aria-hidden="true"/> Ghim</>}
                </button>}
                <button type="button" className="button secondary" aria-expanded={drawerOpen} onClick={() => setDrawerOpen(v => !v)}>
                  <PanelRight size={15} aria-hidden="true"/> {drawerOpen ? 'Ẩn chi tiết' : 'Chi tiết hồ sơ'}
                </button>
              </div>
            </div>
            {activeItem.canRead !== false && <div className="studio-quick-actions">
              {validNext.map(next => (
                <button key={next} type="button" className="button secondary" disabled={actionBusy} onClick={() => void quickStatus(activeItem, next)}>
                  {statuses[next]}
                </button>
              ))}
            </div>}
            {actionMsg && <p role="status">{actionMsg}</p>}
          </div>

          {activeItem.canRead === false ? <ClaimCase item={activeItem}/> : <>
            {drawerOpen && <div className="stack">
              <section className="paper"><h3>Nội dung biểu mẫu</h3><dl className="answer-list"><dt>Ngày gửi</dt><dd>{dateLabel(activeItem.createdAt)}</dd>{activeItem.answers.map(answer => <div key={answer.label}><dt>{answer.label}</dt><dd>{answer.text}</dd></div>)}</dl></section>
              <CaseControls item={activeItem} key={'ctrl-' + activeItem.id}/>
            </div>}
            <Conversation key={activeItem.id} item={activeItem} role="teacher"/>
          </>}
        </>}
      </section>
    </div>
  </div>
}

function TeacherCasesTable() {
  const {cases,consultation} = useDemo()
  const [params, setParams] = useSearchParams()
  const [date, setDate] = useState('')
  const [sort, setSort] = useState('new')
  const [page, setPage] = useState(1)
  const query = params.get('q') ?? ''
  const filter = params.get('status') ?? ''
  const queue = params.get('queue') ?? ''
  const pinnedOnly = params.get('pinned') === '1'
  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, {replace: true})
    setPage(1)
  }
  const priority=new Map(overdueCases(cases).map((item,index)=>[item.id,index]))
  const rows = cases.filter(item => (!pinnedOnly || item.pinned) && (!queue || (item.queue ?? 'consultation')===queue) && (!date || todayKey(new Date(item.createdAt)) === date) && (!filter || item.status === filter) && matches(item.id + ' ' + item.topic, query))
    .sort((a, b) => (priority.get(a.id)??cases.length)-(priority.get(b.id)??cases.length) ||
      b.createdAt.localeCompare(a.createdAt) * (sort === 'old' ? -1 : 1))
  const pages = Math.max(1, Math.ceil(rows.length / 8))
  const current = Math.min(page, pages)
  return <>
    <PageHeading eyebrow="ECHORICAL Studio" title="Hồ sơ tâm sự" description="Tìm kiếm, tiếp nhận và cập nhật hồ sơ."/>
    <OverdueQueue items={cases}/>
    {consultation.caseError && <p role="alert">{consultation.caseError} <button className="button secondary" onClick={consultation.reload}>Thử lại</button></p>}
    <div className="paper">
      <div className="filter-bar studio-filters">
        <label className="field">Mã hồ sơ hoặc chủ đề<input type="search" value={query} onChange={event => setParam('q', event.target.value)} placeholder="Ví dụ LTV-001"/></label>
        <div className="field"><label htmlFor="case-filter-status">Trạng thái</label><select id="case-filter-status" value={filter} onChange={event => setParam('status', event.target.value)}><StatusOptions/></select></div>
        <label className="field">Luồng xử lý<select value={queue} onChange={event=>setParam('queue',event.target.value)}><option value="">Tất cả</option><option value="consultation">Tư vấn</option><option value="feedback">Góp ý</option><option value="positive">Ánh sáng nhỏ</option><option value="connection">Kết nối</option></select></label>
        <label className="field">Ngày gửi<input type="date" value={date} onChange={event => {setDate(event.target.value); setPage(1)}}/></label>
        <label className="field">Sắp xếp<select value={sort} onChange={event => {setSort(event.target.value); setPage(1)}}><option value="new">Mới nhất</option><option value="old">Cũ nhất</option></select></label>
        <label className="choice"><input type="checkbox" checked={pinnedOnly} onChange={e => setParam('pinned', e.target.checked ? '1' : '')}/> Chỉ hồ sơ đã ghim</label>
      </div>
      {liveConsultation && !consultation.caseReady && !consultation.caseError
        ? <MotionPlaceholder label="Đang tải hồ sơ…"/>
        : <CaseTable items={rows.slice((current - 1) * 8, current * 8)}/>}
      {pages > 1 && <nav className="pagination" aria-label="Phân trang"><button className="button secondary" disabled={current <= 1} onClick={() => setPage(current - 1)}>Trang trước</button><span>{current} / {pages}</span><button className="button secondary" disabled={current >= pages} onClick={() => setPage(current + 1)}>Trang tiếp theo</button></nav>}
    </div>
  </>
}

const allowedNext: Record<CaseStatus, CaseStatus[]> = {
  pending: ['accepted'],
  accepted: ['supporting', 'responded', 'directMeetingRequired'],
  supporting: ['responded', 'directMeetingRequired'],
  responded: ['supporting', 'directMeetingRequired'],
  directMeetingRequired: ['supporting', 'responded'],
}

function CaseControls({item}: {item: SupportCase}) {
  const {updateCase} = useDemo()
  const [note,setNote]=useState(item.note)
  const [busy,setBusy]=useState(false)
  const [feedback,setFeedback]=useState('')
  const [failed,setFailed]=useState(false)
  async function save(status?: CaseStatus, text?: string) {
    if (busy) return
    setBusy(true)
    setFailed(false)
    setFeedback('')
    try {await updateCase(item.id,status,text); setFeedback(text===undefined?'Đã cập nhật trạng thái.':'Đã lưu ghi chú.')}
    catch (error) {setFailed(true);setFeedback(actionError(error))}
    finally {setBusy(false)}
  }
  const validNext = allowedNext[item.status] ?? []
  return <aside className="stack">
    <div className="paper stack"><h2>Trạng thái</h2><label className="field">Cập nhật trạng thái hồ sơ<select disabled={busy} value={item.status} onChange={event => void save(event.target.value as CaseStatus)}>
      <option value={item.status}>{statuses[item.status]}</option>
      {validNext.map(next => <option key={next} value={next}>{statuses[next]}</option>)}
    </select></label>
      <button className="button secondary" disabled={busy || !validNext.includes('directMeetingRequired')} onClick={() => save('directMeetingRequired')}>Đề xuất trao đổi trực tiếp</button>
      <h3>Lịch sử trạng thái</h3><ol className="case-history">{[...item.history].reverse().map((entry, i) => <li key={entry.date + i}><strong>{statuses[entry.status]}</strong><small>{dateLabel(entry.date)} · {timeLabel(entry.date)}</small></li>)}</ol>
    </div>
    <form className="paper stack" onSubmit={event => {event.preventDefault(); void save(undefined,note.trim())}}>
      <h2>Ghi chú nội bộ</h2><small className="muted">Ghi chú nội bộ — không gửi cho học sinh.</small><label className="field">Ghi chú<textarea rows={4} value={note} disabled={busy} maxLength={1200} onChange={event => setNote(event.target.value)}/></label>
      <button className="button primary" disabled={busy || note.trim() === item.note}>Lưu ghi chú</button>
      {feedback && <p role={failed?'alert':'status'}>{feedback}</p>}
    </form>
  </aside>
}

function ClaimCase({item}: {item: SupportCase}) {
  const {updateCase}=useDemo()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  async function claim() {
    setBusy(true)
    setError('')
    try {await updateCase(item.id,'accepted')}
    catch (reason) {setError(actionError(reason))}
    finally {setBusy(false)}
  }
  return <section className="paper stack"><h2>Tiếp nhận hồ sơ</h2><p>Tiếp nhận để mở nội dung biểu mẫu và cuộc trò chuyện.</p>
    <button className="button primary" onClick={claim} disabled={busy}>{busy?'Đang tiếp nhận…':'Đã tiếp nhận'}</button>
    {error && <p role="alert">{error}</p>}</section>
}

export function TeacherCaseDetailPage() {
  const {id} = useParams()
  const {cases,consultation} = useDemo()
  const detail = useConsultationDetail(id,liveConsultation,consultation.revision,consultation.checkSession)
  if (liveConsultation && !detail) return <MotionPlaceholder label="Đang tải hồ sơ…"/>
  if (liveConsultation && detail?.error && !detail.missing) return <div className="stack"><p role="alert">{detail.error}</p><button className="button secondary" onClick={consultation.reload}>Thử lại</button></div>
  const item = liveConsultation ? detail?.item : cases.find(entry => entry.id === id)
  if (!item) return <NotFoundPage/>
  return <>
    <TextLink to="/teacher/cases" back>Về hồ sơ tâm sự</TextLink>
    <PageHeading eyebrow={item.id} title={item.topic} description={liveConsultation ? undefined : teacherName}><StatusLabel status={item.status}/></PageHeading>
    {liveConsultation && <CaseBrief item={item}/>}
    {item.canRead === false ? <ClaimCase item={item}/> : <div className="case-detail-grid">
      <div className="stack">
        <section className="paper"><h2>Nội dung biểu mẫu</h2>{item.privacy && <DisclosureDetails {...item.privacy}/>}<dl className="answer-list">{item.answers.map(answer => <div key={answer.label}><dt>{answer.label}</dt><dd>{answer.text}</dd></div>)}</dl></section>
        <Conversation key={item.id} item={item} role="teacher"/>
        {liveConsultation && <ReferralPanel key={'referral:'+item.id} caseId={item.id}/>}
        {!liveConsultation && <TextLink to={'/inbox/' + item.id}>Mở cuộc trò chuyện ở giao diện học sinh</TextLink>}
      </div>
      <CaseControls item={item} key={item.id}/>
    </div>}
  </>
}
