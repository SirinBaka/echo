import { useEffect, useRef, useState } from 'react'
import { Bookmark, ChevronDown, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { useDemo } from '../app/demoStore'
import { actionError, api, liveConsultation } from '../app/consultationApi'
import { dateLabel, teacherName, timeLabel, type CaseStatus, type Role, type SupportCase } from '../data/demo'
import { MotionSubmitIcon, StatusOptions } from '../components/ui'
import { scrollBehavior } from '../app/motionPreference'
import { useNotifications } from './notifications/NotificationProvider'
import { InteractiveCard, Toolkit } from './support-toolkit/SupportToolkit'

type ReplyTemplate = { id: string; title: string; body: string }
const defaultTemplates: ReplyTemplate[] = [
  { id: 't-accept', title: 'Xác nhận tiếp nhận', body: 'Cô đã tiếp nhận lời nhắn của em và đang đọc kỹ câu chuyện em chia sẻ.' },
  { id: 't-more', title: 'Mời chia sẻ thêm', body: 'Cảm ơn em đã tin tưởng viết thư. Nếu em muốn kể thêm, điều gì đang khiến em bận tâm nhất lúc này?' },
  { id: 't-meet', title: 'Đề xuất gặp trực tiếp', body: 'Nếu em thấy thoải mái, mình có thể chọn một khung giờ phù hợp để trao đổi trực tiếp tại phòng tư vấn nhé.' },
]

function ReplyTemplates({onUse}: {onUse: (text: string) => void}) {
  const [templates, setTemplates] = useState<ReplyTemplate[]>(defaultTemplates)
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!liveConsultation) return
    let active = true
    void api<{ templates: ReplyTemplate[] }>('/teacher/templates')
      .then(res => { if (active && res.templates.length) setTemplates(res.templates) })
      .catch(() => {})
    return () => { active = false }
  }, [])

  async function addTemplate() {
    if (!title.trim() || !body.trim()) return
    if (liveConsultation) {
      const created = await api<ReplyTemplate>('/teacher/templates', 'POST', { title: title.trim(), body: body.trim() })
      setTemplates(prev => [created, ...prev])
    } else {
      setTemplates(prev => [{ id: crypto.randomUUID(), title: title.trim(), body: body.trim() }, ...prev])
    }
    setTitle('')
    setBody('')
    setAdding(false)
  }

  async function removeTemplate(id: string) {
    if (liveConsultation && !id.startsWith('t-')) {
      await api<void>(`/teacher/templates/${id}`, 'DELETE').catch(() => {})
    }
    setTemplates(prev => prev.filter(t => t.id !== id))
  }

  const visible = templates.filter(t => !query.trim() || t.title.toLowerCase().includes(query.trim().toLowerCase()))

  return <details className="reply-templates">
    <summary><Bookmark size={16} aria-hidden="true"/> Mẫu phản hồi nhanh</summary>
    <div className="stack">
      <div className="actions">
        <input type="search" placeholder="Tìm mẫu phản hồi…" value={query} onChange={e => setQuery(e.target.value)} style={{ flex: 1, minWidth: 160 }}/>
        <button type="button" className="button secondary" onClick={() => setAdding(v => !v)}><Plus size={15} aria-hidden="true"/> {adding ? 'Đóng' : 'Tạo mẫu'}</button>
      </div>
      {adding && <div className="stack">
        <label className="field">Tên mẫu<input value={title} maxLength={100} onChange={e => setTitle(e.target.value)} placeholder="Ví dụ: Hỏi thăm sau buổi gặp"/></label>
        <label className="field">Nội dung mẫu<textarea rows={3} value={body} maxLength={1500} onChange={e => setBody(e.target.value)}/></label>
        <button type="button" className="button primary" onClick={() => void addTemplate()}>Lưu mẫu</button>
      </div>}
      <div className="studio-template-bar">
        {visible.map(t => <span key={t.id} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
          <button type="button" className="button secondary" onClick={() => onUse(t.body)}>{t.title}</button>
          {!t.id.startsWith('t-') && <button type="button" className="icon-button" aria-label={`Xóa mẫu ${t.title}`} onClick={() => void removeTemplate(t.id)}><Trash2 size={14} aria-hidden="true"/></button>}
        </span>)}
      </div>
    </div>
  </details>
}

export function Conversation({item, role}: {item: SupportCase; role: Role}) {
  const {sendMessage, consultation} = useDemo()
  const {broadcastSync} = useNotifications()
  const [message, setMessage] = useState('')
  const [status, setStatus] = useState<CaseStatus | ''>('')
  const [sendState, setSendState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [feedback,setFeedback] = useState('')
  const [hasNewBelow, setHasNewBelow] = useState(false)
  const requestKey=useRef('')
  const listRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const previousCount = useRef(item.messages.length)
  const originalMessages = useRef(new Set(item.messages.map(message => message.id)))
  const lastReadRef = useRef('')

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(240, Math.max(96, el.scrollHeight)) + 'px'
  }, [message])

  // Draft protection
  useEffect(() => {
    if (!message.trim()) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [message])

  // Mark student messages read when teacher views conversation
  useEffect(() => {
    if (!liveConsultation || role !== 'teacher' || !item.canRead) return
    const latestUnreadStudent = [...item.messages].reverse().find(m => m.senderRole === 'student' && !m.readAt)
    if (latestUnreadStudent && lastReadRef.current !== latestUnreadStudent.id) {
      lastReadRef.current = latestUnreadStudent.id
      void api<void>(`/cases/${encodeURIComponent(item.id)}/read`, 'POST', { messageId: latestUnreadStudent.id })
        .then(() => {
          consultation.reload()
          broadcastSync('read')
        })
        .catch(() => { lastReadRef.current = '' })
    }
  }, [broadcastSync, consultation, item.canRead, item.id, item.messages, role])

  // Smart scroll when new message arrives
  useEffect(() => {
    if (item.messages.length > previousCount.current) {
      const box = listRef.current
      const nearBottom = !box || (box.scrollHeight - box.scrollTop - box.clientHeight < 90)
      if (nearBottom) {
        end.current?.scrollIntoView({block: 'nearest'})
        setHasNewBelow(false)
      } else {
        setHasNewBelow(true)
      }
    }
    previousCount.current = item.messages.length
  }, [item.messages.length])

  async function submit() {
    if (!message.trim() || sendState === 'sending') return
    setSendState('sending')
    setFeedback('')
    const key=requestKey.current ||= crypto.randomUUID()
    try {
      await sendMessage(item.id, role, message.trim(), status || undefined,key)
      requestKey.current=''
      setMessage('')
      setStatus('')
      setSendState('sent')
      setFeedback('Đã gửi hồi âm.')
      broadcastSync('message-sent')
      window.setTimeout(() => setSendState('idle'), 900)
    } catch(error) {
      setSendState('error')
      setFeedback(actionError(error))
    }
  }
  const busy = sendState === 'sending'
  const teacher=role==='teacher'
  const label=teacher?'Viết hồi âm':'Viết lời nhắn'
  return <div className="paper conversation">
    <h2>Cuộc trò chuyện</h2>
    <div ref={listRef} className="message-list" aria-label="Lời nhắn trong hồ sơ" role="log" onScroll={() => {
      const box = listRef.current
      if (box && box.scrollHeight - box.scrollTop - box.clientHeight < 60) setHasNewBelow(false)
    }}>
      {!item.messages.length && <p className="muted">Cuộc trò chuyện chưa có lời nhắn nào.</p>}
      {item.messages.map(msg => <article className={'message ' + msg.senderRole + (originalMessages.current.has(msg.id) ? '' : ' message-new')} key={msg.id}>
        <strong>{msg.senderRole === 'teacher' ? (msg.senderName ?? teacherName) + (msg.source==='gmail'?' · Gmail':'') : 'Học sinh'}</strong>
        {msg.supportCard?<InteractiveCard message={msg} teacher={teacher}/>:<p>{msg.content}</p>}
        <time dateTime={msg.createdAt}>{dateLabel(msg.createdAt)} · {timeLabel(msg.createdAt)}{msg.readAt ? ' · Đã đọc' : ''}</time>
      </article>)}
      <div ref={end}/>
    </div>
    {hasNewBelow && <button type="button" className="button secondary" onClick={() => { end.current?.scrollIntoView({behavior: scrollBehavior(), block: 'nearest'}); setHasNewBelow(false) }}>
      <ChevronDown size={15} aria-hidden="true"/> Có lời hồi âm mới
    </button>}
    {teacher&&<Toolkit caseId={item.id} sent={consultation.reload}/>}
    <form className="stack" onSubmit={event => {event.preventDefault(); void submit()}}>
      {teacher && <ReplyTemplates onUse={text => { requestKey.current=''; setSendState('idle'); setMessage(prev => prev ? `${prev}\n${text}` : text) }}/>}
      <label className="field">{label}
        {teacher && <small className="muted">Lời hồi âm gửi đến học sinh.</small>}
        <textarea ref={textareaRef} rows={4} value={message} disabled={busy} onChange={event => {requestKey.current='';setSendState('idle');setMessage(event.target.value)}} maxLength={1500} required aria-describedby="composer-tip"
          onKeyDown={event => {if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {event.preventDefault(); void submit()}}}/>
      </label>
      <div className="section-row">
        <small id="composer-tip" className="muted">Ctrl + Enter hoặc ⌘ + Enter để gửi.</small>
        <small className="muted">{message.length} / 1500</small>
      </div>
      {teacher && <label className="field">Cập nhật trạng thái khi gửi<select value={status} disabled={busy}
        onChange={event => {requestKey.current='';setStatus(event.target.value as CaseStatus | '')}}><option value="">Giữ trạng thái hiện tại</option><StatusOptions all={false}/></select></label>}
      <div className="actions">
        {sendState === 'error' && <button type="button" className="button secondary" onClick={() => void submit()}><RotateCcw size={15} aria-hidden="true"/> Thử lại</button>}
        <button className="button primary motion-submit" type="submit" aria-busy={busy} disabled={busy || !message.trim()}>
          <MotionSubmitIcon pending={busy} success={sendState==='sent'}/>{busy?'Đang gửi…':sendState==='sent'?'Đã gửi':liveConsultation?'Gửi hồi âm':'Gửi phản hồi demo'}
        </button>
      </div>
      {feedback && <p role={sendState==='error'?'alert':'status'} className={sendState==='error'?'field-error':undefined}>{feedback}</p>}
    </form>
  </div>
}
