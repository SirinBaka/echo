import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { todayKey } from '../data/demo'

const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
export function Calendar({selected, choose, future = false, marked = [], available, todayDate, through, dayLabels}: {
  selected: string; choose: (date: string) => void; future?: boolean; marked?: string[]; available?: string[]; todayDate?: string; through?:string;dayLabels?:Record<string,string>
}) {
  const [month, setMonth] = useState(() => {
    const reference=selected||todayDate
    const date = reference ? new Date(reference + 'T12:00:00') : new Date()
    return new Date(date.getFullYear(), date.getMonth(), 1)
  })
  const year = month.getFullYear()
  const index = month.getMonth()
  const offset = (month.getDay() + 6) % 7
  const length = new Date(year, index + 1, 0).getDate()
  const now = todayDate ? new Date(todayDate + 'T12:00:00') : new Date()
  const today = todayDate ?? todayKey(now)
  const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1)
  const move = (delta: number) => setMonth(new Date(year, index + delta, 1))
  return <div className="calendar">
    <div className="calendar-head"><button type="button" className="icon-button" disabled={future && month <= currentMonth} onClick={() => move(-1)} aria-label="Tháng trước"><ChevronLeft size={18}/></button><strong aria-live="polite">{new Intl.DateTimeFormat('vi-VN', {month: 'long', year: 'numeric'}).format(month)}</strong><button className="icon-button" type="button" disabled={Boolean(through&&todayKey(new Date(year,index+1,1))>through)} onClick={() => move(1)} aria-label="Tháng tiếp theo"><ChevronRight size={18}/></button></div>
    <div key={year+'-'+index} className="calendar-grid" data-calendar-month onKeyDown={event=>{
      if(available===undefined||!(event.target instanceof HTMLButtonElement))return
      const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[event.key]
      if(!step)return
      event.preventDefault()
      const buttons=[...event.currentTarget.querySelectorAll('button')]
      for(let i=buttons.indexOf(event.target)+step;i>=0&&i<buttons.length;i+=step) {
        if(!buttons[i].disabled){buttons[i].focus();break}
      }
    }}>
      {weekdays.map(day => <span className="weekday" key={day}>{day}</span>)}
      {Array.from({length: offset}, (_, i) => <span key={'offset-' + i}/>)}
      {Array.from({length}, (_, i) => {
        const date = new Date(year, index, i + 1)
        const key = todayKey(date)
        const hasSlot = available?.includes(key)
        const suffix = dayLabels?.[key] ? ', '+dayLabels[key] : hasSlot ? ', còn khung giờ' : marked.includes(key) ? ', có mục nhật ký' : ''
        return <button type="button" className={hasSlot || marked.includes(key) ? 'marked' : ''} key={key}
          disabled={(future && key < today) || Boolean(through&&key>through) || (available !== undefined && !hasSlot)} onClick={() => choose(key)}
          aria-pressed={key === selected} aria-current={key === today ? 'date' : undefined}
          aria-label={new Intl.DateTimeFormat('vi-VN', {dateStyle: 'full'}).format(date) + suffix}>{i + 1}</button>
      })}
      {Array.from({length:42-offset-length}, (_, i) => <span key={'end-' + i} aria-hidden="true"/>)}
    </div>
  </div>
}
