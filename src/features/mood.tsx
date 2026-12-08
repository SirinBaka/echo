import { Cloud, Droplet, Flower2, Sprout, ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { liveConsultation } from '../app/consultationApi'
import { useDemo } from '../app/demoStore'
import { AnimatedDivider } from '../components/Botanical'
import { moods, type Mood } from '../data/demo'

function Seed({size, strokeWidth}: {size: number; strokeWidth: number}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 17c-3-3-2-7 2-9 4-2 9-1 13 3-4 0-5 5-8 7-3 2-5 1-7-1Z"/><path d="M7 15c2-3 5-4 9-4"/>
  </svg>
}
const icons = [Droplet, Cloud, Seed, Sprout, Flower2]
const messages = [
  'Bạn có thể dành cho mình một khoảng lặng hôm nay.',
  'Bạn có thể đi chậm và tìm một người mình tin tưởng nếu muốn.',
  'Cảm ơn bạn đã dành một chút thời gian cho mình.',
  'Bạn có thể giữ lại một khoảnh khắc dễ chịu của hôm nay.',
  'Bạn có thể ghi lại điều đã khiến mình mỉm cười.',
]
export function MoodSelector({value, onChange}: {value: Mood | null; onChange: (mood: Mood) => void}) {
  return <div className="mood-options" role="group" aria-label="Chọn cảm xúc">
    {moods.map((mood, index) => {
      const Icon = icons[index]
      return <button key={mood} type="button" aria-pressed={mood === value} onClick={() => onChange(mood)}><span><Icon size={27} strokeWidth={1.5}/></span>{mood}</button>
    })}
  </div>
}

export function MoodCheckIn() {
  const {mood, recordMood,error} = useDemo()
  return <section className="mood-section section-block" aria-labelledby="mood-title">
    <div className="wrap mood-layout"><div><div className="eyebrow">Một khoảng dừng</div><h2 id="mood-title" data-scroll-reveal="type">Hôm nay, bạn<br/>cảm thấy thế nào?</h2><p>Dành một chút thời gian để lắng nghe chính mình.</p></div>
      <div><MoodSelector value={mood?.mood ?? null} onChange={recordMood}/><div className="mood-feedback" aria-live="polite">{mood?.mood && <p>{messages[moods.indexOf(mood.mood)]} Cảm xúc đã được ghi nhận.</p>}</div>{error&&<p role="alert">{error}</p>}<Link to="/journal" className="text-link">Viết vài dòng cho mình <ArrowRight size={17}/></Link></div>
    </div>
    <div className="mood-divider"><AnimatedDivider/></div>
  </section>
}
