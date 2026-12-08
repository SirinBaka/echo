import { useEffect, useId, useRef, useState } from 'react'
import { Maximize2, Minimize2, RotateCcw } from 'lucide-react'
import { MotionSubmitIcon } from '../../components/ui'
import { useDemo } from '../../app/demoStore'
import { actionError, liveConsultation } from '../../app/consultationApi'
import { useNotifications } from '../notifications/NotificationProvider'
import { duration } from '../../motion/tokens'

const messageLimit = 1500

export function ReplyComposer({caseId}: {caseId: string}) {
  const {sendMessage} = useDemo()
  const {broadcastSync} = useNotifications()
  const [message, setMessage] = useState('')
  const [expanded, setExpanded] = useState(false)
  const id = useId()
  const requestKey = useRef('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [sendState, setSendState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    const el = textareaRef.current
    if (!el || expanded || CSS.supports('field-sizing','content')) return
    el.style.height = 'auto'
    el.style.height = Math.min(260, Math.max(118, el.scrollHeight)) + 'px'
  }, [message, expanded])

  useEffect(() => {
    if (sendState !== 'sent') return
    const timer = window.setTimeout(() => setSendState('idle'), duration.cinematic * 1000)
    return () => window.clearTimeout(timer)
  }, [sendState])

  useEffect(() => {
    if (!message.trim()) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [message])

  async function submit() {
    const content = message.trim()
    if (!content || content.length > messageLimit || sendState === 'sending') return
    setSendState('sending')
    setFeedback('')
    const key = requestKey.current ||= crypto.randomUUID()
    try {
      await sendMessage(caseId, 'student', content, undefined, key)
      requestKey.current = ''
      setMessage('')
      setSendState('sent')
      setFeedback('Đã gửi lời nhắn.')
      broadcastSync('message-sent')
    } catch (error) {
      setSendState('error')
      setFeedback(actionError(error))
    }
  }

  const busy = sendState === 'sending'

  return <section className={'bl-reply bl-paper-grain' + (sendState === 'sent' ? ' bl-reply--sent' : '')} aria-labelledby={id + '-heading'}>
    <h2 id={id + '-heading'}>Viết tiếp câu chuyện của bạn.</h2>
    <p>Bạn có thể hồi âm khi cảm thấy sẵn sàng.</p>
    <form className="bl-reply-form" onSubmit={event => {event.preventDefault(); void submit()}}>
      <div className="bl-reply-label">
        <label htmlFor={id}>{liveConsultation ? 'Viết lời nhắn' : 'Viết lời nhắn demo'}</label>
        <button type="button" aria-label={expanded ? 'Thu gọn vùng viết' : 'Mở rộng vùng viết'} title={expanded ? 'Thu gọn vùng viết' : 'Mở rộng vùng viết'}
          aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
          {expanded ? <Minimize2 size={16} aria-hidden="true"/> : <Maximize2 size={16} aria-hidden="true"/>}
        </button>
      </div>
      <textarea ref={textareaRef} id={id} rows={expanded ? 10 : 5} placeholder="Bạn muốn chia sẻ thêm điều gì?" value={message} disabled={busy}
        onChange={event => {requestKey.current=''; setSendState('idle'); setMessage(event.target.value)}}
        maxLength={messageLimit} required aria-describedby={id + '-demo ' + id + '-keys'}
        onKeyDown={event => {
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
            event.preventDefault()
            void submit()
          }
        }}/>
      <div className="bl-reply-meta"><small id={id + '-keys'}>Ctrl + Enter hoặc ⌘ + Enter để gửi.</small><small aria-label={message.length + ' trên ' + messageLimit + ' ký tự'}>{message.length} / {messageLimit}</small></div>
      <div className="bl-reply-footer"><p id={id + '-demo'}>Thư sẽ xuất hiện trong hồ sơ của bạn và Studio của giáo viên phụ trách.</p>
        <div className="actions">
          {sendState === 'error' && <button type="button" className="button secondary" onClick={() => void submit()}><RotateCcw size={15} aria-hidden="true"/> Thử lại</button>}
          <button className="button primary motion-submit" type="submit" aria-busy={busy} disabled={busy || !message.trim()}>
            {busy ? 'Đang gửi…' : sendState === 'sent' ? 'Đã gửi' : 'Gửi lời hồi âm'} <MotionSubmitIcon pending={busy} success={sendState === 'sent'}/>
          </button>
        </div>
        {feedback && <p role={sendState === 'error' ? 'alert' : 'status'} className={sendState === 'error' ? 'field-error bl-reply-feedback' : 'bl-reply-feedback'}>{feedback}</p>}
      </div>
    </form>
  </section>
}
