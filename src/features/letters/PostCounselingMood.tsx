import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { useDemo } from '../../app/demoStore'
import { dateLabel, moods, type Mood, type SupportCase } from '../../data/demo'

const emojiByMood: Record<Mood, string> = {
  'Rất buồn': '😢',
  'Không ổn': '😔',
  'Bình thường': '😐',
  'Khá tốt': '🙂',
  'Rất vui': '😊',
}

const feedbackByMood: Record<Mood, string> = {
  'Rất buồn': 'Cảm ơn bạn đã thành thật với cảm xúc của mình. Bạn không phải đi qua điều này một mình.',
  'Không ổn': 'Nếu lòng vẫn còn nặng, bạn có thể viết tiếp cho thầy cô bất cứ lúc nào nhé.',
  'Bình thường': 'Cảm ơn bạn đã dành thời gian lắng nghe bản thân sau buổi trao đổi.',
  'Khá tốt': 'Thật vui vì bạn đã thấy nhẹ nhõm hơn phần nào.',
  'Rất vui': 'Tuyệt vời! Mong khu vườn nhỏ của bạn sẽ luôn giữ được sự bình yên này.',
}

export function moodEmoji(mood: Mood) {
  return emojiByMood[mood]
}

export function PostCounselingMood({item, delayMs = 350}: {item: SupportCase; delayMs?: number}) {
  const {recordCaseMood} = useDemo()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [selected, setSelected] = useState<Mood | null>(item.postMood?.mood ?? null)
  const [note, setNote] = useState(item.postMood?.note ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const resolved = item.status === 'responded' || item.messages.some(message => message.senderRole === 'teacher')

  useEffect(() => {
    setSelected(item.postMood?.mood ?? null)
    setNote(item.postMood?.note ?? '')
  }, [item.postMood?.mood, item.postMood?.note])

  useEffect(() => {
    if (!resolved || item.postMood || dismissed) return
    const timer = window.setTimeout(() => setOpen(true), delayMs)
    return () => window.clearTimeout(timer)
  }, [resolved, item.postMood, dismissed, delayMs])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  }, [open])

  if (!resolved) return null

  function closeLater() {
    setDismissed(true)
    setOpen(false)
    setError('')
  }

  async function submit() {
    if (!selected || busy) return
    setBusy(true)
    setError('')
    try {
      await recordCaseMood(item.id, selected, note.trim())
      setOpen(false)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Chưa thể lưu cảm xúc lúc này. Bạn thử lại sau nhé.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    {item.postMood ? (
      <section className="bl-post-mood-result" aria-label="Cảm xúc sau khi được tư vấn">
        <span className="bl-post-mood-emoji" role="img" aria-label={item.postMood.mood}>{emojiByMood[item.postMood.mood]}</span>
        <div className="bl-post-mood-copy">
          <div className="bl-post-mood-head">
            <strong>Cảm xúc sau tư vấn: {item.postMood.mood}</strong>
            <time dateTime={item.postMood.recordedAt}>{dateLabel(item.postMood.recordedAt)}</time>
          </div>
          <p>{feedbackByMood[item.postMood.mood]}</p>
          {item.postMood.note && <p className="bl-post-mood-note">“{item.postMood.note}”</p>}
          <div className="bl-post-mood-actions">
            <button type="button" className="quiet-button" onClick={() => { setError(''); setOpen(true) }}>Đổi cảm xúc</button>
            <Link to="/garden" className="quiet-button">Ghé thăm Khu vườn</Link>
          </div>
        </div>
      </section>
    ) : (
      <section className="bl-post-mood-prompt" aria-label="Chia sẻ cảm xúc sau khi đọc thư">
        <p>Sau khi đọc lời hồi âm, bạn có muốn ghi lại cảm xúc lúc này không?</p>
        <button type="button" className="button secondary" onClick={() => { setError(''); setOpen(true) }}>Chọn emoji cảm xúc</button>
      </section>
    )}

    <dialog ref={dialogRef} className="dialog bl-mood-dialog" aria-labelledby="bl-mood-dialog-title"
      onCancel={event => { event.preventDefault(); closeLater() }}
      onClick={event => { if (event.target === dialogRef.current) closeLater() }}>
      <div className="dialog-inner">
        <header>
          <div>
            <span className="eyebrow">Một khoảng dừng nhỏ</span>
            <h2 id="bl-mood-dialog-title">Sau khi được tư vấn, bạn cảm thấy thế nào?</h2>
          </div>
          <button type="button" className="icon-button" aria-label="Đóng" onClick={closeLater}><X size={20}/></button>
        </header>
        <p className="bl-mood-lead">Chọn một biểu tượng cảm xúc gần nhất với tâm trạng của bạn lúc này.</p>
        <div className="bl-emoji-grid" role="group" aria-label="Chọn emoji cảm xúc">
          {moods.map(mood => (
            <button key={mood} type="button" className="bl-emoji-option" aria-pressed={selected === mood}
              onClick={() => setSelected(mood)}>
              <span className="bl-emoji-glyph" aria-hidden="true">{emojiByMood[mood]}</span>
              <span className="bl-emoji-label">{mood}</span>
            </button>
          ))}
        </div>
        <label className="field bl-mood-field">
          <span>Ghi chú ngắn cho riêng bạn (tùy chọn)</span>
          <textarea rows={2} maxLength={280} placeholder="Ví dụ: Mình thấy nhẹ lòng hơn sau khi đọc thư..."
            value={note} onChange={event => setNote(event.target.value)}/>
        </label>
        {error && <p className="bl-mood-error" role="alert">{error}</p>}
        <div className="actions bl-mood-dialog-actions">
          <button type="button" className="button primary" disabled={!selected || busy} onClick={() => void submit()}>
            {busy ? 'Đang lưu...' : 'Xác nhận cảm xúc'}
          </button>
          <button type="button" className="quiet-button" onClick={closeLater}>Để sau</button>
        </div>
      </div>
    </dialog>
  </>
}
