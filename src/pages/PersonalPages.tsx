import { useEffect, useRef, useState } from 'react'
import { liveConsultation } from '../app/consultationApi'
import { LiveAppointments } from '../features/consultation/LiveAppointments'
import { useDemo } from '../app/demoStore'
import { Calendar } from '../components/Calendar'
import { Breadcrumb, Dialog, PageHeading, TextLink } from '../components/ui'
import { dateLabel, todayKey, type JournalEntry, type Mood } from '../data/demo'
import { MoodSelector } from '../features/mood'

const decorations = [['sage', 'Nhánh lá'], ['rose', 'Hoa hồng'], ['sand', 'Hạt giống']]
export function JournalPage() {
  const {mood, journal, saveJournal, deleteJournal,error,busy} = useDemo()
  const [date, setDate] = useState(todayKey)
  const [chosenMood, setChosenMood] = useState<Mood | null>(mood?.mood ?? null)
  const [note, setNote] = useState('')
  const [decoration, setDecoration] = useState('sage')
  const [editing, setEditing] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const moodTouched = useRef(false)
  useEffect(() => {
    if (!editing && !moodTouched.current && mood?.mood) setChosenMood(mood.mood)
  }, [editing, mood?.mood])
  const entries = journal.filter(item => item.date === date)
  function reset(next = date) {
    moodTouched.current = false
    setDate(next); setEditing(null); setNote(''); setDecoration('sage'); setChosenMood(mood?.mood ?? null)
  }
  function edit(item: JournalEntry) {
    setEditing(item.id); setNote(item.note); setDate(item.date); setChosenMood(item.mood); setDecoration(item.decoration)
    document.getElementById('journal-note')?.focus()
  }
  return <div className="wrap inner-page"><Breadcrumb items={[{label: 'Khu vườn', to: '/garden'}, {label: 'Nhật ký'}]}/><PageHeading title="Nhật ký cảm xúc." description="Một trang giấy riêng cho những điều bạn muốn giữ lại."/>
    <div className="journal-layout"><div>
      <form className={'paper stack notebook notebook-' + decoration} onSubmit={async event => {
        event.preventDefault()
        if (busy || !note.trim()) return
        if(await saveJournal({id: editing ?? crypto.randomUUID(), mood: chosenMood, date, note: note.trim(), decoration})!==false) reset()
      }}>
        <h2>{editing ? 'Chỉnh sửa trang nhật ký' : 'Viết một trang mới'}</h2><time dateTime={date}>{dateLabel(date)}</time>{error&&<p role="alert">{error}</p>}
        <MoodSelector value={chosenMood} onChange={next => {moodTouched.current = true; setChosenMood(next)}}/>
        <label className="field" htmlFor="journal-note">Điều mình muốn viết<textarea id="journal-note" value={note} onChange={event => setNote(event.target.value)} rows={7} maxLength={3000} required/></label>
        <label className="field">Trang trí trang giấy<select value={decoration} onChange={event => setDecoration(event.target.value)}>{decorations.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <div className="actions"><button className="button primary" disabled={busy || !note.trim()}>Lưu nhật ký</button>{editing && <button className="button secondary" type="button" onClick={() => reset()}>Hủy chỉnh sửa</button>}</div>
      </form>
      <section className="journal-entries"><h2>Những trang đã viết</h2>{entries.length ? entries.map(entry => <article key={entry.id} className={'paper notebook notebook-' + entry.decoration}><small>{entry.mood ?? 'Trang nhật ký'}</small><p className="preserve-text">{entry.note}</p><div className="actions"><button className="button secondary" onClick={() => edit(entry)}>Chỉnh sửa</button><button className="quiet-button" onClick={() => setDeleteId(entry.id)}>Xóa mục</button></div></article>) : <p className="muted">Ngày này chưa có trang nhật ký nào.</p>}</section>
    </div><aside className="paper"><Calendar selected={date} choose={reset} marked={journal.map(item => item.date)}/></aside></div>
    {deleteId && <Dialog title="Xóa mục nhật ký?" onClose={() => setDeleteId(null)}><p>Mục này sẽ được xóa khỏi nhật ký.</p><div className="actions"><button className="button secondary" onClick={() => setDeleteId(null)}>Giữ mục này</button><button className="button primary" onClick={async () => {if(await deleteJournal(deleteId)===false)return; if (editing === deleteId) reset(); setDeleteId(null)}}>Xóa mục</button></div></Dialog>}
  </div>
}

const slots = ['08:30', '10:00', '13:30', '15:00']
export function AppointmentPage() {
  return liveConsultation?<div className="wrap inner-page booking-page"><Breadcrumb items={[{label:'Đặt lịch tư vấn'}]}/><PageHeading title="Đặt lịch tư vấn" description="Chọn thời gian thuận tiện để trao đổi với cô tư vấn."/><LiveAppointments/><TextLink to="/support#find-support">Tìm nơi hỗ trợ</TextLink></div>:<DemoAppointments/>
}
function DemoAppointments() {
  const {appointments, setAppointment, updateAppointment} = useDemo()
  const [date, setDate] = useState(todayKey)
  const [time, setTime] = useState('')
  const [confirmed, setConfirmed] = useState('')
  const newAppointment = appointments.find(item => item.id === confirmed)
  const booked = appointments.filter(item => item.date === date && item.status !== 'canceled').map(item => item.time)
  return <div className="wrap inner-page booking-page"><Breadcrumb items={[{label: 'Đặt lịch tư vấn'}]}/><PageHeading title="Đặt lịch tư vấn" description="Chọn ngày và khung giờ phù hợp để trao đổi cùng phòng tư vấn tâm lý học đường."/>
    <div className="appointment-layout"><section className="paper booking-sheet stack"><h2>Chọn ngày</h2><Calendar selected={date} choose={next => {setDate(next); setTime('')}} future/></section>
      <form className="paper booking-sheet booking-form stack" onSubmit={event => {
        event.preventDefault()
        if (!time || booked.includes(time) || date < todayKey()) return
        const fields = new FormData(event.currentTarget)
        setConfirmed(setAppointment({date, time, type: String(fields.get('type')), note: String(fields.get('note')).trim()}))
        setTime('')
        event.currentTarget.reset()
      }}>
        <div className="booking-form-heading"><h2>Chọn giờ trao đổi</h2><p>{dateLabel(date)}</p></div>
        <fieldset className="field"><legend>Khung giờ trao đổi</legend><div className="live-slot-grid">{slots.map(slot => <label className="choice" key={slot}><input type="radio" name="time" disabled={booked.includes(slot)} checked={time === slot} onChange={() => setTime(slot)}/>{slot}</label>)}</div></fieldset>
        <label className="field">Hình thức trao đổi<select name="type"><option>Trực tiếp tại trường</option><option>Trao đổi trực tuyến</option></select></label>
        <label className="field">Ghi chú (tùy chọn)<textarea name="note" maxLength={500} rows={3}/></label>
        <button className="button primary" disabled={!time}>Gửi yêu cầu đặt lịch</button>
        {newAppointment && newAppointment.status !== 'canceled' && <p className="notice" role="status">Đã ghi nhận yêu cầu lúc {newAppointment.time}, ngày {dateLabel(newAppointment.date)}.</p>}
      </form>
    </div>
    <section className="journal-entries"><h2>Yêu cầu của bạn</h2>{appointments.length ? appointments.map(item => <article key={item.id} className="paper appointment-row"><div><strong>{dateLabel(item.date)} · {item.time}</strong><p>{item.type}</p><small>{item.status === 'pending' ? 'Chờ xem xét' : item.status === 'confirmed' ? 'Đã xác nhận' : 'Đã hủy'}</small></div>{item.status !== 'canceled' && <button className="button secondary" onClick={() => updateAppointment(item.id, 'canceled')}>Hủy yêu cầu</button>}</article>) : <p className="muted">Bạn chưa có yêu cầu tư vấn nào.</p>}</section>
    <TextLink to="/support">Xem thông tin hỗ trợ</TextLink>
  </div>
}
