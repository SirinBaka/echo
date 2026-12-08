import { useEffect, useId, useRef, useState } from 'react'
import { Bell, BellRing, CalendarDays, CheckCheck, FileText, Mail } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { liveConsultation } from '../../app/consultationApi'
import { useDemo } from '../../app/demoStore'
import { dateLabel, timeLabel } from '../../data/demo'
import { useNotifications, type NotificationItem } from '../notifications/NotificationProvider'
import { useStudentPin } from '../student-pin/StudentPinContext'
import { supportNotificationRoute } from '../notifications/notificationRoute'
import { MotionIndicator } from '../../components/MotionIndicator'

type NotifTab = 'all' | 'unread' | 'messages' | 'cases' | 'appointments'

const notifTabs: Array<[NotifTab, string]> = [
  ['all', 'Tất cả'],
  ['unread', 'Chưa đọc'],
  ['messages', 'Hộp thư'],
  ['cases', 'Hồ sơ'],
  ['appointments', 'Lịch'],
]

export function NotificationCenter({ mode }: { mode: 'student' | 'teacher' }) {
  const { consultation } = useDemo()
  const {
    notifications,
    summary,
    markRead,
    markAllRead,
    openPermissionPrompt,
    pushPermission,
    pushSubscribed,
  } = useNotifications()
  const studentPin = useStudentPin()
  const [open, setOpen] = useState(false)
  const [opened, setOpened] = useState(false)
  const [tab, setTab] = useState<NotifTab>('all')
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const tabGroup = useId()
  const navigate = useNavigate()
  const enabled = liveConsultation && (mode === 'student' || consultation.account?.role === 'teacher')

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (container.current && !container.current.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {setOpen(false);trigger.current?.focus()}
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!enabled) return null

  const unreadCount = summary.unreadNotifications
  const filtered = notifications.filter(item => {
    if (tab === 'unread') return !item.readAt
    if (tab === 'messages') return item.type.includes('REPLY')
    if (tab === 'cases') return item.type.includes('CASE')
    if (tab === 'appointments') return item.type.includes('APPOINTMENT')
    return true
  })

  async function openNotification(item: NotificationItem) {
    if (!item.readAt) await markRead(item.id).catch(() => {})
    setOpen(false)
    const support=supportNotificationRoute(item,mode==='teacher')
    if (support) {
      navigate(support)
    } else if (item.caseCode) {
      navigate(mode === 'teacher' ? `/teacher/messages?case=${encodeURIComponent(item.caseCode)}` : `/inbox/${item.caseCode}`)
    } else if (item.appointmentId) {
      navigate((mode === 'teacher' ? '/teacher/appointments/' : '/appointments/') + item.appointmentId)
    }
  }

  function IconFor({ type }: { type: string }) {
    if (type.includes('APPOINTMENT')) return <CalendarDays size={15} aria-hidden="true" />
    if (type.includes('REPLY')) return <Mail size={15} aria-hidden="true" />
    return <FileText size={15} aria-hidden="true" />
  }

  return (
    <div className="notification-center" ref={container} style={{ position: 'relative' }}>
      <button
        ref={trigger}
        type="button"
        className="icon-button"
        aria-label={`Thông báo${unreadCount > 0 ? ` (${unreadCount} chưa đọc)` : ''}`}
        aria-expanded={open}
        onClick={() => {
          if (open) {
            setOpen(false)
            return
          }
          if (mode === 'student' && studentPin?.profile) {
            studentPin.requestUnlock('xem danh sách thông báo', () => {
              setOpened(true)
              setOpen(true)
            })
            return
          }
          setOpened(true)
          setOpen(true)
        }}
      >
        <Bell size={20} aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="notification-badge" aria-hidden="true">
            <span key={unreadCount}>{unreadCount > 99 ? '99+' : unreadCount}</span>
          </span>
        )}
      </button>
      {opened && (
        <div className="paper stack cg-notif-popover" hidden={!open} inert={!open} role="region" aria-label="Danh sách thông báo">
          <div className="section-row">
            <strong>Thông báo</strong>
            <div className="actions">
              {!pushSubscribed && pushPermission !== 'unsupported' && (
                <button
                  type="button"
                  className="quiet-button"
                  onClick={() => {
                    setOpen(false)
                    openPermissionPrompt()
                  }}
                >
                  <BellRing size={14} aria-hidden="true" /> Bật Push
                </button>
              )}
              {unreadCount > 0 && (
                <button type="button" className="quiet-button" onClick={() => void markAllRead()}>
                  <CheckCheck size={15} aria-hidden="true" /> Đọc hết
                </button>
              )}
            </div>
          </div>

          <div className="cg-notif-tabs motion-track" role="tablist" aria-label="Nhóm thông báo" onKeyDown={event => {
            const direction = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
            if (!direction && event.key !== 'Home' && event.key !== 'End') return
            event.preventDefault()
            const index = notifTabs.findIndex(([id]) => id === tab)
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? notifTabs.length - 1 :
              (index + direction + notifTabs.length) % notifTabs.length
            setTab(notifTabs[next][0])
            event.currentTarget.querySelectorAll('button')[next]?.focus()
          }}>
            {notifTabs.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={tabGroup+'-'+id}
                aria-controls={tabGroup+'-panel'}
                aria-selected={tab === id}
                tabIndex={tab === id ? 0 : -1}
                className="quiet-button"
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
            <MotionIndicator activeSelector="[aria-selected=true]" selection={tab} underline/>
          </div>

          <div id={tabGroup+'-panel'} role="tabpanel" aria-labelledby={tabGroup+'-'+tab}>
          {filtered.length === 0 ? (
            <p className="muted">Chưa có thông báo trong mục này.</p>
          ) : (
            <ul className="cg-notif-list">
              {filtered.map(item => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={'cg-notif-item' + (item.readAt ? '' : ' unread')}
                    onClick={() => void openNotification(item)}
                  >
                    <span className="cg-notif-icon"><IconFor type={item.type} /></span>
                    <span className="cg-notif-copy">
                      <span>{item.title}</span>
                      <small className="muted">{dateLabel(item.createdAt)} · {timeLabel(item.createdAt)}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          </div>

          {mode === 'teacher' && (
            <button
              type="button"
              className="quiet-button"
              onClick={() => {
                setOpen(false)
                navigate('/teacher/settings')
              }}
            >
              Cài đặt thông báo
            </button>
          )}
        </div>
      )}
    </div>
  )
}
