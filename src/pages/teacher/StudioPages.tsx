import { useEffect, useState, type CSSProperties } from 'react'
import { ArrowRight, CalendarDays, Sprout } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useDemo } from '../../app/demoStore'
import { api, liveConsultation } from '../../app/consultationApi'
import { Access, SignOut } from '../../features/consultation/Access'
import { LiveAppointments } from '../../features/consultation/LiveAppointments'
import { useConsultationSync } from '../../app/useConsultationSync'
import { OverdueQueue } from '../../features/consultation/Overdue'
import { NotificationSettings, useNotifications } from '../../features/notifications/NotificationProvider'
import { Brand } from '../../components/Layout'
import { ThemeControl } from '../../components/ThemeControl'
import { AnimatedCounter } from '../../components/MotionElements'
import { HeroArt } from '../../components/Botanical'
import { ButtonLink, EmptyState, PageHeading, TextLink } from '../../components/ui'
import { MotionSettings } from '../../components/MotionSettings'
import { appointmentStatuses, dateLabel, statuses, todayKey, type Appointment, type CaseStatus, type SupportCase } from '../../data/demo'
import { CaseTable } from './CasePages'
import { PresenceControl } from '../../features/teacher-presence/TeacherPresence'
import { useEchoFeature } from '../../app/echoFeatures'
import { SupportOperationsOverview } from '../../features/support-operations/SmartQueue'

function counts(items: string[]) {
  const result = new Map<string, number>()
  items.forEach(item => result.set(item, (result.get(item) ?? 0) + 1))
  return [...result.entries()]
}
function AnalyticsChart({title, rows}: {title: string; rows: Array<[string, number]>}) {
  const maximum = Math.max(1, ...rows.map(([, amount]) => amount))
  return <section className="paper chart" data-scroll-draw><h2>{title}</h2>{rows.length ? <ul>{rows.map(([label, amount]) => <li key={label}><span>{label}</span><div className="chart-track" aria-hidden="true"><i style={{'--bar-width': amount / maximum * 100 + '%'} as CSSProperties}/></div><strong>{amount}</strong></li>)}</ul> : <p className="muted">Chưa có dữ liệu.</p>}</section>
}
function Charts({cases}: {cases: SupportCase[]}) {
  const topics = counts(cases.map(item => item.topic)).sort((a,b) => b[1] - a[1]).slice(0, 6)
  const dates = counts(cases.map(item => todayKey(new Date(item.createdAt)))).sort(([a], [b]) => a.localeCompare(b)).slice(-7).map(([date, amount]): [string, number] => [dateLabel(date), amount])
  return <div className="chart-grid"><AnalyticsChart title="Chủ đề hồ sơ" rows={topics}/><AnalyticsChart title="Hồ sơ theo ngày gửi" rows={dates}/></div>
}
export function TeacherDashboardPage() {
  const safety=useEchoFeature('safetyCenter')
  const resources=useEchoFeature('moonlitSupport')
  const {cases, appointments, consultation} = useDemo()
  const {summary} = useNotifications()
  const [serverAppointments,setServerAppointments]=useState<Appointment[]>([])
  useConsultationSync({enabled:liveConsultation,scope:'studio-dashboard-appointments',
    read:()=>api<{appointments:Appointment[]}>('/studio/appointments'),
    receive:({appointments})=>setServerAppointments(appointments),
  })
  const upcoming = (liveConsultation?serverAppointments:appointments).filter(item => item.status !== 'canceled' && item.date >= todayKey()).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
  const actionNeeded = cases
    .filter(item => item.status === 'pending' || (item.unreadCount ?? 0) > 0 || item.unread)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 6)
  const pendingCount = cases.filter(item => item.status === 'pending').length
  const supportingCount = cases.filter(item => item.status === 'supporting').length
  const respondedCount = cases.filter(item => item.status === 'responded').length
  const unreadLetters = liveConsultation ? summary.unreadMessages : cases.filter(item => item.status === 'pending' || item.unread).length

  return <div className="stack dashboard">
    <PageHeading eyebrow="ECHORICAL Studio" title={'Xin chào, ' + (consultation.account?.name ?? 'Giáo viên tư vấn') + '.'} description="Tổng quan hoạt động hỗ trợ học sinh."/>
    <PresenceControl/>
    <SupportOperationsOverview/>
    {safety&&<TextLink to="/teacher/safety">Mở hàng chờ điều phối an toàn</TextLink>}
    {resources&&<TextLink to="/teacher/resources">Quản lý tài nguyên hỗ trợ</TextLink>}
    {consultation.caseError && <p role="alert">{consultation.caseError} <button className="button secondary" onClick={consultation.reload}>Thử lại</button></p>}

    <div className="stat-grid">
      <Link to="/teacher/messages" className="paper stat status-pending"><span>Chưa tiếp nhận</span><AnimatedCounter value={pendingCount}/><ArrowRight size={17}/></Link>
      <Link to="/teacher/messages" className="paper stat status-accepted"><span>Thư chưa đọc</span><AnimatedCounter value={unreadLetters}/><ArrowRight size={17}/></Link>
      <Link to="/teacher/cases?status=supporting" className="paper stat status-supporting"><span>Đang hỗ trợ</span><AnimatedCounter value={supportingCount}/><ArrowRight size={17}/></Link>
      <Link to="/teacher/cases?status=responded" className="paper stat status-responded"><span>Đã phản hồi</span><AnimatedCounter value={respondedCount}/><ArrowRight size={17}/></Link>
      <Link to="/teacher/appointments" className="paper stat"><span>Lịch sắp tới</span><AnimatedCounter value={upcoming.length}/><ArrowRight size={17}/></Link>
    </div>

    <div className="chart-grid">
      <section className="paper stack">
        <div className="section-row"><h2>Hộp thư cần xử lý</h2><TextLink to="/teacher/messages">Mở hộp thư đến</TextLink></div>
        {actionNeeded.length ? <ul className="studio-split-items">
          {actionNeeded.map(item => <li key={item.id}>
            <Link to={'/teacher/messages?case=' + encodeURIComponent(item.id)} className="studio-split-item">
              <div className="section-row"><strong>{item.id} · {item.topic}</strong><small className="muted">{statuses[item.status]}</small></div>
              <small className="muted">{dateLabel(item.updatedAt)} · {(item.unreadCount ?? 0) > 0 ? `${item.unreadCount} tin chưa đọc` : 'Chờ tiếp nhận'}</small>
            </Link>
          </li>)}
        </ul> : <p className="muted">Hiện không còn hồ sơ hoặc tin nhắn chờ xử lý.</p>}
      </section>

      <section className="paper stack">
        <div className="section-row"><h2>Lịch tư vấn sắp tới</h2><TextLink to="/teacher/appointments">Mở lịch tư vấn</TextLink></div>
        {upcoming.length ? <ul>{upcoming.slice(0, 5).map(item => <li key={item.id}>{dateLabel(item.date)} · {item.time} · {appointmentStatuses[item.status]}</li>)}</ul> : <p className="muted">Chưa có lịch tư vấn sắp tới.</p>}
      </section>
    </div>

    <OverdueQueue items={cases}/>
    <div className="paper table-panel"><div className="section-row"><h2>Hồ sơ gần đây</h2><TextLink to="/teacher/cases">Xem tất cả</TextLink></div><CaseTable items={[...cases].sort((a,b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)}/></div>
  </div>
}
type TeacherAnalyticsData = {
  totalCases: number
  repliedCases: number
  avgFirstResponseMinutes: number | null
  byStatus: { status: CaseStatus; count: number }[]
  byTopic: { topic: string; count: number }[]
  appointments: { status: string; count: number }[]
}

export function TeacherAnalyticsPage() {
  const reflection=useEchoFeature('reflectionLab')
  const {cases} = useDemo()
  const [server, setServer] = useState<TeacherAnalyticsData>()
  useEffect(() => {
    if (!liveConsultation) return
    let active = true
    void api<TeacherAnalyticsData>('/teacher/analytics').then(data => { if (active) setServer(data) }).catch(() => {})
    return () => { active = false }
  }, [cases.length])
  const statusRows: Array<[string, number]> = server
    ? Object.entries(statuses).map(([key, label]) => [label, server.byStatus.find(r => r.status === key)?.count ?? 0])
    : Object.entries(statuses).map(([key, label]) => [label, cases.filter(item => item.status === key as CaseStatus).length])
  const topicRows: Array<[string, number]> = server
    ? server.byTopic.map(r => [r.topic, r.count])
    : counts(cases.map(item => item.topic)).sort((a,b) => b[1] - a[1]).slice(0, 6)
  return <div className="stack"><PageHeading title="Thống kê Studio" description="Số liệu tổng hợp từ hồ sơ tiếp nhận và xử lý trong đơn vị."/>
    {reflection&&<TextLink to="/teacher/analytics/reflection">Thống kê phản hồi tự nguyện</TextLink>}
    {server && <div className="stat-grid">
      <div className="paper stat"><span>Tổng hồ sơ</span><strong>{server.totalCases}</strong></div>
      <div className="paper stat"><span>Đã phản hồi</span><strong>{server.repliedCases}</strong></div>
      <div className="paper stat"><span>Tỷ lệ phản hồi</span><strong>{server.totalCases ? Math.round(server.repliedCases / server.totalCases * 100) : 0}%</strong></div>
      <div className="paper stat"><span>Phản hồi đầu TB</span><strong>{server.avgFirstResponseMinutes == null ? '—' : server.avgFirstResponseMinutes + ' phút'}</strong></div>
    </div>}
    {liveConsultation ? <div className="chart-grid"><AnalyticsChart title="Chủ đề hồ sơ" rows={topicRows}/><AnalyticsChart title="Hồ sơ theo trạng thái" rows={statusRows}/></div> :
      <><Charts cases={cases}/><AnalyticsChart title="Hồ sơ theo trạng thái" rows={statusRows}/></>}
  </div>
}
export function TeacherAppointmentsPage() {
  return liveConsultation?<div className="stack"><PageHeading title="Lịch tư vấn"/><LiveAppointments channel="studio"/></div>:<DemoTeacherAppointments/>
}
function DemoTeacherAppointments() {
  const {appointments, updateAppointment} = useDemo()
  return <div className="stack"><PageHeading title="Lịch tư vấn" description="Xem, xác nhận hoặc hủy yêu cầu tư vấn."/>
    {!appointments.length ? <EmptyState title="Chưa có yêu cầu tư vấn nào."><TextLink to="/appointment">Mở lịch ở giao diện học sinh</TextLink></EmptyState> : appointments.map(item => <article className="paper appointment-row" key={item.id}><div><span className="eyebrow"><CalendarDays size={17}/> Lịch tư vấn</span><h2>{dateLabel(item.date)} · {item.time}</h2><p>{item.type} · {appointmentStatuses[item.status]}</p>{item.note && <p className="preserve-text">{item.note}</p>}</div>
    {item.status !== 'canceled' && <div className="actions">{item.status === 'pending' && <button className="button primary" onClick={() => updateAppointment(item.id, 'confirmed')}>Xác nhận lịch</button>}<button className="button secondary" onClick={() => updateAppointment(item.id, 'canceled')}>Hủy yêu cầu</button></div>}</article>)}
  </div>
}
function IntegrationStatus() {
  const [status,setStatus]=useState<{gmailEnabled:boolean}>()
  const [failed,setFailed]=useState(false)
  useEffect(()=>{
    let current=true
    void api<{gmailEnabled:boolean}>('/integrations').then(result=>{if(current)setStatus(result)}).catch(()=>{if(current)setFailed(true)})
    return ()=>{current=false}
  },[])
  return <section className="paper stack"><h2>Tích hợp phòng tư vấn</h2>
    {failed ? <p role="alert">Chưa đọc được trạng thái tích hợp.</p> : status ?
      <p>Gmail công vụ · {status.gmailEnabled?'Đã cấu hình':'Chưa cấu hình'}</p>
      : <p role="status">Đang kiểm tra tích hợp…</p>}
    <SignOut/>
  </section>
}
export function TeacherSettingsPage() {
  return <div className="stack"><PageHeading title="Cài đặt Studio" description="Quản lý giao diện, tích hợp và phiên làm việc."/>
    <section className="paper stack"><h2>Giao diện</h2><ThemeControl showLabel/><MotionSettings/></section>
    {liveConsultation && <NotificationSettings/>}
    <PresenceControl withSchedule/>
    {liveConsultation && <IntegrationStatus/>}
  </div>
}
export function TeacherLoginPage() {
  return <div className="login-layout" id="main">
    <div className="login-art"><Brand/><HeroArt/><p>“Mọi tiếng lòng đều xứng đáng được lắng nghe.”</p></div>
    <div className="login-main"><div className="login-theme"><ThemeControl/></div><div className="eyebrow"><Sprout size={19}/> ECHORICAL Studio</div><PageHeading title="Góc giáo viên" description="Phòng tư vấn tâm lý học đường"/>
    {liveConsultation ? <Access role="teacher"><ButtonLink to="/teacher" arrow>Mở Studio</ButtonLink></Access> : <ButtonLink to="/teacher" arrow>Mở Studio</ButtonLink>}<TextLink to="/" back>Quay lại khu vườn</TextLink></div>
  </div>
}
