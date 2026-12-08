import { useEffect, useState } from 'react'
import { CalendarDays, ChartNoAxesColumnIncreasing, ChevronLeft, FlaskConical, Inbox, Keyboard, LayoutDashboard, Leaf, Mail, Menu, PanelLeftClose, PanelLeftOpen, RefreshCw, Search, Settings } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useDemo } from '../app/demoStore'
import { usePresenceHeartbeat } from '../features/teacher-presence/TeacherPresence'
import { teacherName } from '../data/demo'
import { jars, jarPath } from '../data/jars'
import { BotanicalBranch, BotanicalLogo } from './Botanical'
import { ScrollControls } from './ScrollEffects'
import { useActiveChapter } from '../hooks/useScrollEffects'
import { ThemeControl } from './ThemeControl'
import { MotionIndicator } from './MotionIndicator'
import { Dialog } from './ui'
import { Access, SignOut } from '../features/consultation/Access'
import { NotificationCenter } from '../features/consultation/NotificationCenter'
import { StudentPinProvider } from '../features/student-pin/StudentPinContext'
import { useNotifications } from '../features/notifications/NotificationProvider'
import { api, liveConsultation } from '../app/consultationApi'

const publicNav = [
  {section: 'home', route: '/', label: 'Trang chủ'},
  {section: 'five-jars', route: '/jars', label: 'Lọ cảm xúc'},
  {section: 'garden-preview', route: '/garden', label: 'Khu vườn'},
  {section: 'library-preview', route: '/library', label: 'Thư viện'},
  {section: 'teachers', route: '/about', label: 'Về chúng mình'},
]
const studioNav = [
  {to: '/teacher', label: 'Tổng quan', icon: LayoutDashboard},
  {to: '/teacher/cases', label: 'Hồ sơ tâm sự', icon: FlaskConical},
  {to: '/teacher/messages', label: 'Tin nhắn', icon: Inbox},
  {to: '/teacher/appointments', label: 'Lịch trao đổi', icon: CalendarDays},
  {to: '/teacher/analytics', label: 'Thống kê', icon: ChartNoAxesColumnIncreasing},
  {to: '/teacher/settings', label: 'Cài đặt', icon: Settings},
]

export function Brand({studio = false}: {studio?: boolean}) {
  return <Link to={studio ? '/teacher' : '/'} className="brand">
    <span className="brand-mark"><BotanicalLogo/></span><span className="brand-text"><strong>ECHORICAL</strong><small>{studio ? 'Studio' : 'Khu vườn cảm xúc'}</small></span>
  </Link>
}

function PublicLinks({chapter, onClick}: {chapter?: string; onClick?: () => void}) {
  const {pathname, hash} = useLocation()
  const onHome = pathname === '/'
  const current = onHome
    ? publicNav.find(({section}) => chapter ? chapter === section : hash === '#' + section) ?? publicNav[0]
    : publicNav.find(({route}) => pathname === route || pathname.startsWith(route + '/'))

  return <>{publicNav.map(item => <Link key={item.section} to={'/#' + item.section}
    state={{ sectionFrom: pathname }} onClick={onClick}
    className={current === item ? 'active' : undefined}
    aria-current={current === item ? (onHome ? 'location' : 'page') : undefined}>{item.label}</Link>)}</>
}

function Header() {
  const {pathname, hash} = useLocation()
  const [menu, setMenu] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [meetingEnabled,setMeetingEnabled]=useState(!liveConsultation)
  const navWidth = meetingEnabled && liveConsultation ? 1161 : 1061
  const [wideNav, setWideNav] = useState(() => window.innerWidth >= navWidth)
  const chapter = useActiveChapter(pathname, wideNav || menu)
  useEffect(() => {
    const media = matchMedia('(min-width: '+navWidth+'px)')
    const sync = () => setWideNav(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [navWidth])
  useEffect(()=>{
    if(!liveConsultation)return
    let active=true
    void api<{enabled:boolean}>('/guest/meetings/config').then(({enabled})=>{if(active)setMeetingEnabled(enabled)}).catch(()=>{})
    return ()=>{active=false}
  },[])
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, {passive: true})
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  const close = () => setMenu(false)
  return <header className={'site-header' + (scrolled ? ' scrolled' : '') + (liveConsultation&&meetingEnabled?' site-header--meetings':'')}>
    <div className="wrap header-inner">
      <Brand/>
      <nav className="desktop-nav motion-track" aria-label="Điều hướng chính"><PublicLinks chapter={chapter}/>
        {liveConsultation&&meetingEnabled&&<NavLink to="/appointments">Đặt lịch trao đổi</NavLink>}
        {wideNav && <MotionIndicator activeSelector="a.active" selection={pathname+hash+chapter+meetingEnabled} underline/>}
      </nav>
      <div className="header-actions">
        <NotificationCenter mode="student"/>
        <Link to="/inbox" className="icon-button" aria-label="Hộp thư"><Mail size={21} aria-hidden="true"/></Link>
        <ThemeControl className="header-theme"/>
        <Link to="/jars" className="button primary header-cta"><Leaf size={17}/> Sẻ chia ngay</Link>
        <button className="icon-button mobile-menu" onClick={() => setMenu(true)} aria-label="Mở trình đơn"><Menu size={23}/></button>
      </div>
    </div>
    {menu && <Dialog title="Khu vườn cảm xúc" className="drawer" onClose={close}><nav className="mobile-nav" aria-label="Điều hướng di động">
      <PublicLinks chapter={chapter} onClick={close}/><Link to={jarPath(jars[0])} onClick={close}>Viết tâm sự</Link>{meetingEnabled&&<Link to={liveConsultation?'/appointments':'/appointment'} onClick={close}>Đặt lịch trao đổi</Link>}<Link to="/inbox" onClick={close}>Mở hộp thư</Link><Link to="/journal" onClick={close}>Nhật ký cảm xúc</Link><Link to="/support" onClick={close}>Thông tin hỗ trợ</Link><Link to="/teacher/login" onClick={close}>Góc giáo viên</Link>
    </nav><ThemeControl className="drawer-theme" showLabel/></Dialog>}
    <ScrollControls/>
  </header>
}

function Footer() {
  return <footer className="footer">
    <BotanicalBranch className="footer-branch"/>
    <div className="wrap footer-content">
      <div><Brand/><p>Bản hòa âm của thế giới cảm xúc.</p><p>Một không gian sẻ chia và kết nối tâm lý học đường.</p></div>
      <div><h2>Khám phá</h2><Link to="/garden">Khu vườn của tôi</Link><Link to="/journal">Nhật ký cảm xúc</Link><Link to="/#postcards">Góc bưu thiếp</Link><Link to="/library">Thư viện cảm xúc</Link><Link to="/about">Dự án khoa học kỹ thuật</Link></div>
      <div><h2>Lọ cảm xúc</h2>{jars.map(jar => <Link key={jar.id} to={jarPath(jar)}>{jar.name}</Link>)}</div>
      <div><h2>Kết nối & hỗ trợ</h2><Link to="/appointment">Đặt lịch tư vấn</Link><Link to="/support#find-support">Tìm nơi hỗ trợ</Link><Link to="/support">Thông tin hỗ trợ</Link><Link to="/privacy">Quyền riêng tư</Link><Link to="/teacher/login">Góc giáo viên</Link></div>
    </div>
    <div className="wrap footer-bottom"><span>© {new Date().getFullYear()} ECHORICAL</span><span>Healing Garden</span></div>
  </footer>
}

export function StudentLayout() {
  const {pathname} = useLocation()
  return <StudentPinProvider><a className="skip-link" href="#main">Đến nội dung chính</a><Header/><main id="main" tabIndex={-1} key={pathname}><Outlet/></main><Footer/></StudentPinProvider>
}

function StudioLinks({close, collapsed = false, unread = 0}: {close?: () => void; collapsed?: boolean; unread?: number}) {
  return <nav aria-label="Điều hướng giáo viên" className="studio-nav">
    {studioNav.map(({to, label, icon: Icon}) => <NavLink end={to === '/teacher'} key={to} to={to} onClick={close} data-tooltip={collapsed ? label : undefined} aria-label={label}>
      <Icon size={19}/><span>{label}</span>
      {to === '/teacher/messages' && unread > 0 && <small className="studio-nav-badge" aria-label={`${unread} chưa đọc`}>{unread > 99 ? '99+' : unread}</small>}
    </NavLink>)}
    <Link to="/" onClick={close} aria-label="Quay lại website" data-tooltip={collapsed ? 'Quay lại website' : undefined}><ChevronLeft size={19}/><span>Quay lại website</span></Link>
  </nav>
}

export function TeacherLayout() {
  return <Access role="teacher"><StudioLayout/></Access>
}

function StudioLayout() {
  const {consultation} = useDemo()
  usePresenceHeartbeat(liveConsultation && consultation.account?.role==='teacher')
  const {summary} = useNotifications()
  const [drawer, setDrawer] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('echorical.studio.sidebar') === 'collapsed' } catch { return false }
  })
  const [query, setQuery] = useState('')
  const navigate = useNavigate()
  const {pathname} = useLocation()
  const page = studioNav.find(item => item.to === pathname)?.label ?? (pathname.startsWith('/teacher/appointments/')?'Lịch trao đổi':'Chi tiết hồ sơ')

  useEffect(() => {
    try { localStorage.setItem('echorical.studio.sidebar', collapsed ? 'collapsed' : 'expanded') } catch {}
  }, [collapsed])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        document.getElementById('studio-search-input')?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return <div className={'studio' + (collapsed ? ' studio-collapsed' : '')}>
    <a className="skip-link" href="#main">Đến nội dung chính</a>
    <aside className="studio-sidebar"><Brand studio/><StudioLinks collapsed={collapsed} unread={summary.unreadMessages}/></aside>
    <div className="studio-workspace">
      <header className="studio-topbar">
        <button className="icon-button studio-collapse" aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <PanelLeftOpen size={20}/> : <PanelLeftClose size={20}/>}</button>
        <button className="icon-button studio-menu" aria-label="Mở điều hướng giáo viên" onClick={() => setDrawer(true)}><Menu size={21}/></button>
        <span className="studio-crumb"><Link to="/teacher">Studio</Link> / {page}</span>
        <form role="search" className="studio-search" onSubmit={event => {event.preventDefault(); navigate('/teacher/cases?q=' + encodeURIComponent(query.trim()))}}>
          <input id="studio-search-input" aria-label="Tìm hồ sơ trong Studio" placeholder="Tìm hồ sơ… (Ctrl+K)" value={query} onChange={event => setQuery(event.target.value)}/><button className="icon-button" aria-label="Tìm trong Studio"><Search size={18}/></button>
        </form>
        <ThemeControl/>
        <div className="studio-tools">
        <button type="button" className="icon-button" aria-label="Phím tắt Studio" title="Phím tắt Studio" onClick={() => setShortcutsOpen(true)}>
          <Keyboard size={17} aria-hidden="true"/>
        </button>
        {liveConsultation && <>
          <span className="muted studio-sync-state" title="Trạng thái đồng bộ dữ liệu">
            {consultation.syncState === 'connected' ? 'Đã đồng bộ' : consultation.syncState === 'disconnected' ? 'Mất kết nối' : 'Đang kết nối'}
          </span>
          <button type="button" className="icon-button" aria-label="Tải lại dữ liệu" title="Tải lại dữ liệu" onClick={consultation.reload}>
            <RefreshCw size={17} aria-hidden="true"/>
          </button>
          <NotificationCenter mode="teacher"/>
        </>}
        <span className="studio-user">{consultation.account?.name ?? teacherName}<small>{liveConsultation ? 'Studio' : 'Chế độ demo'}</small></span><SignOut/>
        </div>
      </header>
      <main id="main" className="studio-main" tabIndex={-1} key={pathname}><Outlet/></main>
    </div>
    {drawer && <Dialog className="drawer" title="ECHORICAL Studio" onClose={() => setDrawer(false)}><StudioLinks unread={summary.unreadMessages} close={() => setDrawer(false)}/></Dialog>}
    {shortcutsOpen && <Dialog title="Phím tắt ECHORICAL Studio" onClose={() => setShortcutsOpen(false)}>
      <dl className="answer-list">
        <dt>Ctrl + K</dt><dd>Mở nhanh ô tìm kiếm hồ sơ</dd>
        <dt>Ctrl + Enter</dt><dd>Gửi lời hồi âm khi đang soạn thư</dd>
        <dt>↑ / ↓</dt><dd>Di chuyển giữa các hồ sơ trong danh sách Hộp thư</dd>
        <dt>Esc</dt><dd>Đóng hộp thoại hoặc ngăn chi tiết</dd>
      </dl>
    </Dialog>}
  </div>
}

export function AppLayout() {
  const {pathname} = useLocation()
  useEffect(() => {
    const previous = history.scrollRestoration
    history.scrollRestoration = 'manual'
    return () => { history.scrollRestoration = previous }
  }, [])
  useEffect(() => {
    const robots = document.querySelector('meta[name="robots"]') ?? document.head.appendChild(document.createElement('meta'))
    robots.setAttribute('name', 'robots')
    robots.setAttribute('content', /^\/(teacher|inbox|admin)(\/|$)/.test(pathname) ? 'noindex, follow' : 'index, follow')
  }, [pathname])
  return <Outlet/>
}

