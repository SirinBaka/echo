import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowRight, Bookmark, Cloud, Compass, Copy, Heart, Moon, Send, Sparkles, Sun, Wind } from 'lucide-react'
import { useSiteContent } from '../app/siteContent'
import { useDemo } from '../app/demoStore'
import { Envelope } from '../components/Botanical'
import { Dialog } from '../components/ui'

function shuffledOrder(length: number, avoidFirst?: number) {
  const order = Array.from({ length }, (_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  if (length > 1 && avoidFirst !== undefined && order[0] === avoidFirst) {
    const swap = 1 + Math.floor(Math.random() * (length - 1))
    ;[order[0], order[swap]] = [order[swap], order[0]]
  }
  return order
}

function moodLabel(tag: string) {
  const stripped = tag.replace(/^Khi\s+/i, '')
  return stripped.charAt(0).toUpperCase() + stripped.slice(1)
}

const moodIcons: Record<string, typeof Moon> = {
  'Khi bạn mệt mỏi': Moon,
  'Khi bạn áp lực': Wind,
  'Khi bạn cô đơn': Cloud,
  'Khi bạn mất tự tin': Compass,
  'Khi bạn cần động lực': Sun,
  'Gửi một người bạn': Heart,
}

export function PostcardViewer({standalone = false}: {standalone?: boolean}) {
  const {savedCards, saveCard,busy,error} = useDemo()
  const {postcards}=useSiteContent()
  const groups = useMemo(() => [...new Set(postcards.map(item => item.tag))], [postcards])
  const [selectedTag, setSelectedTag] = useState<string | null>(null)
  const [moodPromptOpen, setMoodPromptOpen] = useState(standalone)
  const activePostcards = useMemo(
    () => standalone && selectedTag ? postcards.filter(item => item.tag === selectedTag) : postcards,
    [postcards, selectedTag, standalone],
  )
  const [deck, setDeck] = useState<{tag: string | null; length: number; order: number[]; pos: number}>(() => ({
    tag: null,
    length: activePostcards.length,
    order: shuffledOrder(activePostcards.length),
    pos: 0,
  }))
  const [view, setView] = useState<'closed' | 'card' | 'share' | 'done'>(standalone ? 'card' : 'closed')
  const [hovered, setHovered] = useState(false)
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    if (deck.length !== activePostcards.length || deck.tag !== selectedTag) {
      setDeck({ tag: selectedTag, length: activePostcards.length, order: shuffledOrder(activePostcards.length), pos: 0 })
    }
  }, [activePostcards.length, deck.length, deck.tag, selectedTag])

  const index = deck.order[deck.pos] ?? 0
  const card = activePostcards[index] ?? activePostcards[0] ?? postcards[0]
  const active = view !== 'closed'

  const step = useCallback((direction: number) => {
    setFeedback('')
    setDeck(current => {
      if (!activePostcards.length) return current
      const nextPos = current.pos + direction
      if (nextPos >= current.order.length) {
        const lastIndex = current.order[current.pos]
        return { tag: selectedTag, length: activePostcards.length, order: shuffledOrder(activePostcards.length, lastIndex), pos: 0 }
      }
      if (nextPos < 0) {
        return { ...current, pos: current.order.length - 1 }
      }
      return { ...current, pos: nextPos }
    })
  }, [activePostcards.length, selectedTag])

  useEffect(() => {
    if (view !== 'card' || hovered || (standalone && moodPromptOpen) || activePostcards.length <= 1) return
    const timer = window.setInterval(() => {
      if (!document.hidden) step(1)
    }, 5000)
    return () => window.clearInterval(timer)
  }, [activePostcards.length, hovered, moodPromptOpen, standalone, step, view])

  async function copyText() {
    try { await navigator.clipboard.writeText(card.text); setFeedback('Đã sao chép lời nhắn.') }
    catch { setFeedback('Bạn có thể chọn lời nhắn để sao chép thủ công.') }
  }
  const start = () => {
    setFeedback('')
    setDeck(current => ({
      tag: selectedTag,
      length: activePostcards.length,
      order: shuffledOrder(activePostcards.length, current.order[current.pos]),
      pos: 0,
    }))
    setView('card')
  }
  function chooseMood(tag: string) {
    setSelectedTag(tag)
    setMoodPromptOpen(false)
    setFeedback('')
    setView('card')
  }
  const panel = <>
    {view === 'card' && <>
      {standalone && <div className="postcard-mood-bar">
        <span>Tâm trạng hiện tại: <strong>{moodLabel(selectedTag ?? card.tag)}</strong></span>
        <button type="button" className="button secondary" onClick={() => setMoodPromptOpen(true)}>
          <Sparkles size={16} aria-hidden="true"/> Đổi tâm trạng
        </button>
      </div>}
      <div className="postcard-paper" aria-live="polite" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
        <Envelope open/><div className="eyebrow">{moodLabel(card.tag)}</div><blockquote>“{card.text}”</blockquote><p>Thân gửi bạn</p>
      </div>
      <div className="actions"><button className="button secondary" disabled={busy} onClick={() => saveCard(card.slug,!savedCards.includes(card.slug))} aria-pressed={savedCards.includes(card.slug)}><Bookmark size={16}/>{savedCards.includes(card.slug) ? 'Đã lưu bưu thiếp' : 'Lưu bưu thiếp'}</button><button className="button secondary" onClick={copyText}><Copy size={16}/> Sao chép</button><button className="button primary" onClick={() => setView('share')}><Send size={16}/> Gửi lời nhắn</button></div>
      <div className="postcard-feedback muted" role="status">{error || feedback}</div>
    </>}
    {view === 'share' && <form className="stack" onSubmit={event => {event.preventDefault(); setView('done')}}>
      <blockquote>“{card.text}”</blockquote>
      <label className="field">Tên hiển thị (không bắt buộc)<input placeholder="Một người bạn" maxLength={80} autoComplete="off"/></label>
      <div className="actions"><button className="button secondary" type="button" onClick={() => { setFeedback(''); setView('card') }}>Quay lại</button><button className="button primary">Hoàn tất</button></div>
    </form>}
    {view === 'done' && <div className="empty-state"><Envelope open/><h3>Thông điệp đã sẵn sàng!</h3><p>Bạn có thể sao chép hoặc chia sẻ bưu thiếp này đến người thân yêu.</p><button className="button primary" onClick={() => { setFeedback(''); setView('card') }}>Quay lại bưu thiếp</button></div>}
  </>
  if (standalone) return <>
    {moodPromptOpen && <Dialog title="Hôm nay bạn đang cảm thấy thế nào?" onClose={() => { if (!selectedTag && groups[0]) setSelectedTag(groups[0]); setMoodPromptOpen(false) }}>
      <p className="muted">Chọn tâm trạng hiện tại để ECHO gửi bạn những lời nhắn phù hợp.</p>
      <div className="mood-picker-grid">
        {groups.map(tag => {
          const count = postcards.filter(item => item.tag === tag).length
          const Icon = moodIcons[tag] ?? Sparkles
          return <button
            key={tag}
            type="button"
            className="mood-picker-btn"
            aria-pressed={selectedTag === tag}
            onClick={() => chooseMood(tag)}
          >
            <span className="mood-picker-icon" aria-hidden="true"><Icon size={20} strokeWidth={1.65}/></span>
            <span><strong>{moodLabel(tag)}</strong><small className="muted" style={{ display: 'block' }}>{count} lời nhắn</small></span>
          </button>
        })}
      </div>
    </Dialog>}
    <div className="paper postcard-standalone">{panel}</div>
  </>
  return <><button className="button primary" onClick={start}>Mở một bưu thiếp <ArrowRight size={17}/></button>{active && <Dialog title="Bưu thiếp dịu dàng" onClose={() => setView('closed')}>{panel}</Dialog>}</>
}
