import { Component, lazy, Suspense, useEffect, useMemo, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'
import { liveConsultation } from './consultationApi'
import { AppLayout, StudentLayout, TeacherLayout } from '../components/Layout'
import { ButtonLink } from '../components/ui'
import { PageTransition } from '../components/MotionElements'
import { rememberScroll, savedScroll } from '../motion/routeScroll'
import { scrollBehavior } from './motionPreference'
import { useScrollReveals } from '../hooks/useScrollEffects'
import HomePage from '../pages/HomePage'
import { DemoProvider } from './demoStore'
import { NotificationProvider, useNotifications } from '../features/notifications/NotificationProvider'
import { LetterSkeleton } from '../features/letters/LetterSkeleton'

const Admin = lazy(() => import('../pages/AdminPage'))
const Jars = lazy(() => import('../pages/JarsPages').then(module => ({default: module.JarsPage})))
const Jar = lazy(() => import('../pages/JarsPages').then(module => ({default: module.JarDetailPage})))
const Inbox = lazy(() => import('../pages/InboxPages').then(module => ({default: module.InboxPage})))
const Recovery = lazy(() => import('../features/echo-identity/Identity'))
const Urgent = lazy(() => import('../features/support-operations/UrgentSupport'))
const StudentJourney = lazy(() => import('../features/support-operations/Journey').then(m=>({default:m.StudentJourney})))
const TeacherJourney = lazy(() => import('../features/support-operations/Journey').then(m=>({default:m.TeacherJourney})))
const SmartQueue = lazy(() => import('../features/support-operations/SmartQueue'))
const Moonlit = lazy(() => import('../features/moonlit-support/MoonlitSupport'))
const Conversation = lazy(() => import('../pages/InboxPages').then(module => ({default: module.ConversationPage})))
const Garden = lazy(() => import('../pages/GardenPage'))
const Journal = lazy(() => import('../pages/PersonalPages').then(module => ({default: module.JournalPage})))
const Appointment = lazy(() => import('../pages/PersonalPages').then(module => ({default: module.AppointmentPage})))
const Library = lazy(() => import('../pages/LibraryPages').then(module => ({default: module.LibraryPage})))
const Article = lazy(() => import('../pages/LibraryPages').then(module => ({default: module.ArticlePage})))
const About = lazy(() => import('../pages/InfoPages').then(module => ({default: module.AboutPage})))
const Support = lazy(() => import('../pages/InfoPages').then(module => ({default: module.SupportPage})))
const Privacy = lazy(() => import('../pages/InfoPages').then(module => ({default: module.PrivacyPage})))
const NotFound = lazy(() => import('../pages/InfoPages').then(module => ({default: module.NotFoundPage})))
const Login = lazy(() => import('../pages/teacher/StudioPages').then(module => ({default: module.TeacherLoginPage})))
const Dashboard = lazy(() => import('../pages/teacher/StudioPages').then(module => ({default: module.TeacherDashboardPage})))
const Cases = lazy(() => import('../pages/teacher/CasePages').then(module => ({default: module.TeacherCasesPage})))
const Case = lazy(() => import('../pages/teacher/CasePages').then(module => ({default: module.TeacherCaseDetailPage})))
const Appointments = lazy(() => import('../pages/teacher/StudioPages').then(module => ({default: module.TeacherAppointmentsPage})))
const Analytics = lazy(() => import('../pages/teacher/StudioPages').then(module => ({default: module.TeacherAnalyticsPage})))
const Research = lazy(() => import('../features/reflection-lab/Research'))
const Safety = lazy(() => import('../features/safety-center/SafetyCenter'))
const Resources = lazy(() => import('../features/moonlit-support/Resources'))
const Settings = lazy(() => import('../pages/teacher/StudioPages').then(module => ({default: module.TeacherSettingsPage})))
const MeetingLanding = lazy(() => import('../features/appointments/GardenMeetings').then(m=>({default:m.MeetingLanding})))
const BookMeeting = lazy(() => import('../features/appointments/GardenMeetings').then(m=>({default:m.BookMeeting})))
const MyMeetings = lazy(() => import('../features/appointments/GardenMeetings').then(m=>({default:m.MyMeetings})))
const MeetingDetail = lazy(() => import('../features/appointments/GardenMeetings').then(m=>({default:m.MeetingDetail})))
const MeetingsStudio = lazy(() => import('../features/appointments/MeetingsStudio').then(m=>({default:m.MeetingsStudio})))
const MeetingAvailability = lazy(() => import('../features/appointments/MeetingsStudio').then(m=>({default:m.MeetingAvailability})))
const MeetingAnalytics = lazy(() => import('../features/appointments/MeetingsStudio').then(m=>({default:m.MeetingAnalytics})))

function RoutePage({children, title}: {children: ReactNode; title?: string}) {
  const {pathname, hash, key, state} = useLocation()
  const {setPageTitle} = useNotifications()
  const action = useNavigationType()
  const sectionVisit = hash ? key : undefined
  const restored = useMemo(() => action === 'POP' ? savedScroll(key) : undefined, [key, action])
  const startFromTop = Boolean(hash && action !== 'POP' && state?.sectionFrom && state.sectionFrom !== pathname)
  useScrollReveals(pathname)
  useEffect(() => {
    setPageTitle(title)
  }, [setPageTitle, title])
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const anchor = hash ? document.getElementById(hash.slice(1)) : null
      if (restored !== undefined) {
        window.scrollTo({top: restored, behavior: 'instant'})
        const focusTarget = anchor ?? document.getElementById('main')
        focusTarget?.focus({preventScroll: true})
        return
      }
      if (anchor) {
        if (startFromTop) window.scrollTo({ top: 0, behavior: 'instant' })
        anchor.focus({ preventScroll: true })
        anchor.scrollIntoView({ behavior: scrollBehavior(), block: 'start' })
        return
      }
      window.scrollTo({ top: 0, behavior: 'instant' })
      if (pathname !== '/') document.getElementById('main')?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [pathname, hash, sectionVisit, startFromTop, restored])
  useEffect(() => {
    const save = () => rememberScroll(key)
    window.addEventListener('scroll', save, { passive: true })
    return () => window.removeEventListener('scroll', save)
  }, [key])
  return pathname === '/' ? children : <PageTransition botanical={/^\/(jars|inbox|garden)(\/|$)/.test(pathname)}>{children}</PageTransition>
}
class PageErrorBoundary extends Component<{children: ReactNode}, {failed: boolean}> {
  state = {failed: false}
  static getDerivedStateFromError() { return {failed: true} }
  render() {
    if (!this.state.failed) return this.props.children
    return <div className="wrap inner-page stack" role="alert">
      <h1>Trang này chưa thể mở.</h1>
      <p>Bạn có thể quay về trang chủ hoặc tải lại ứng dụng.</p>
      <div className="actions"><ButtonLink to="/" secondary>Quay về trang chủ</ButtonLink><button className="button primary" onClick={() => window.location.reload()}>Tải lại trang</button></div>
    </div>
  }
}

function PageBoundary({children}: {children: ReactNode}) {
  const {pathname} = useLocation()
  return <PageErrorBoundary key={pathname}>{children}</PageErrorBoundary>
}

function page(content: ReactNode, title?: string, fallback?: ReactNode) {
  return <PageBoundary><Suspense fallback={fallback ?? <div className="wait-state wrap" role="status"><span/> Đang mở trang…</div>}><RoutePage title={title}>{content}</RoutePage></Suspense></PageBoundary>
}

export default function App() {
  return <BrowserRouter><DemoProvider><NotificationProvider><Routes>
    <Route element={<AppLayout/>}>
      <Route path="admin" element={page(<Admin/>, 'Quản trị')}/>
      <Route element={<StudentLayout/>}>
        <Route index element={page(<HomePage/>)}/>
        <Route path="jars" element={page(<Jars/>, 'Lọ cảm xúc')}/>
        <Route path="jars/:slug" element={page(<Jar/>, 'Chiếc lọ cảm xúc')}/>
        <Route path="inbox" element={page(<Inbox/>, 'Hộp thư', <LetterSkeleton/>)}/>
        <Route path="inbox/recover" element={page(<Recovery/>, 'Tìm lại hộp thư')}/>
        <Route path="inbox/journey" element={page(<StudentJourney/>, 'Hồ sơ đồng hành')}/>
        <Route path="urgent-support" element={page(<Urgent/>, 'Hỗ trợ gấp')}/>
        <Route path="inbox/:id" element={page(<Conversation/>, 'Đọc thư', <LetterSkeleton reading/>)}/>
        <Route path="garden" element={page(<Garden/>, 'Khu vườn của tôi')}/>
        <Route path="journal" element={page(<Journal/>, 'Nhật ký cảm xúc')}/>
        <Route path="appointment" element={liveConsultation?<Navigate to="/appointments" replace/>:page(<Appointment/>, 'Đặt lịch tư vấn')}/>
        <Route path="appointments" element={page(<MeetingLanding/>, 'Garden Meetings')}/>
        <Route path="appointments/book" element={page(<BookMeeting/>, 'Đặt lịch trao đổi')}/>
        <Route path="appointments/me" element={page(<MyMeetings/>, 'Lịch hẹn của tôi')}/>
        <Route path="appointments/:id" element={page(<MeetingDetail/>, 'Chi tiết cuộc hẹn')}/>
        <Route path="appointments/:id/reschedule" element={page(<MeetingDetail reschedule/>, 'Đề xuất đổi lịch')}/>
        <Route path="library" element={page(<Library/>, 'Thư viện cảm xúc')}/>
        <Route path="library/:slug" element={page(<Article/>, 'Bài viết')}/>
        <Route path="about" element={page(<About/>, 'Về chúng mình')}/>
        <Route path="support" element={page(<Support/>, 'Thông tin hỗ trợ')}/>
        <Route path="moonlit-support/:activity?" element={page(<Moonlit/>, 'Khoảng lặng ngoài giờ')}/>
        <Route path="privacy" element={page(<Privacy/>, 'Quyền riêng tư')}/>
        <Route path="*" element={page(<NotFound/>, 'Không tìm thấy trang')}/>
      </Route>
      <Route path="teacher/login" element={page(<Login/>, 'Góc giáo viên')}/>
      <Route path="teacher" element={<TeacherLayout/>}>
        <Route index element={page(<Dashboard/>, 'Tổng quan Studio')}/>
        <Route path="cases" element={page(<Cases/>, 'Hồ sơ tâm sự')}/>
        <Route path="cases/:id" element={page(<Case/>, 'Chi tiết hồ sơ')}/>
        <Route path="messages" element={page(<Cases messagesOnly/>, 'Tin nhắn Studio')}/>
        <Route path="appointments" element={page(liveConsultation?<MeetingsStudio/>:<Appointments/>, 'Lịch trao đổi Studio')}/>
        <Route path="appointments/availability" element={page(<MeetingAvailability/>, 'Cấu hình lịch')}/>
        <Route path="appointments/settings" element={<Navigate to="/teacher/appointments/availability" replace/>}/>
        <Route path="appointments/calendar" element={page(<MeetingsStudio/>, 'Lịch trao đổi Studio')}/>
        <Route path="appointments/requests" element={page(<MeetingsStudio requestsOnly/>, 'Yêu cầu đặt lịch')}/>
        <Route path="appointments/analytics" element={page(<MeetingAnalytics/>, 'Thống kê cuộc hẹn')}/>
        <Route path="appointments/:id" element={page(<MeetingDetail studio/>, 'Chi tiết cuộc hẹn')}/>
        <Route path="analytics" element={page(<Analytics/>, 'Thống kê Studio')}/>
        <Route path="analytics/reflection" element={page(<Research/>, 'Thống kê phản hồi')}/>
        <Route path="safety" element={page(<Safety/>, 'Điều phối an toàn')}/>
        <Route path="support-queue" element={page(<SmartQueue/>, 'Điều phối hỗ trợ')}/>
        <Route path="journeys/:code?" element={page(<TeacherJourney/>, 'Hồ sơ đồng hành')}/>
        <Route path="resources" element={page(<Resources/>, 'Tài nguyên hỗ trợ')}/>
        <Route path="settings" element={page(<Settings/>, 'Cài đặt Studio')}/>
        <Route path="*" element={page(<NotFound/>, 'Không tìm thấy trang')}/>
      </Route>
    </Route>
  </Routes></NotificationProvider></DemoProvider></BrowserRouter>
}
