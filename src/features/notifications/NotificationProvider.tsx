import { createContext, useCallback, useContext, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react'
import { Bell, BellRing, Check, Mail, Send, Volume2, X } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { actionError, api, ensureGuestSession, liveConsultation } from '../../app/consultationApi'
import { useDemo } from '../../app/demoStore'
import { useConsultationSync } from '../../app/useConsultationSync'
import { Dialog } from '../../components/ui'
import { formatTabTitle } from '../../utils/tabTitle'
import { updateFaviconBadge } from '../../utils/faviconBadge'
import { supportNotificationRoute } from './notificationRoute'

export type NotificationItem = {
  id: string
  type: string
  caseCode: string | null
  appointmentId: string | null
  title: string
  createdAt: string
  readAt: string | null
}

export type NotificationPreferences = {
  tabBadge: boolean
  faviconBadge: boolean
  inAppToast: boolean
  webPush: boolean
  sound: boolean
  quietStart: string | null
  quietEnd: string | null
}

export type UnreadSummary = {
  unreadMessages: number
  unreadConversations: number
  unreadNotifications: number
  pendingCases: number
}

type PushDevice = {
  id: string
  deviceLabel: string
  createdAt: string
  lastSuccessAt: string | null
  endpointHash: string
}

type ToastState = {
  id: string
  title: string
  actionLabel: string
  to: string
  important: boolean
}

const defaultPrefs: NotificationPreferences = {
  tabBadge: true,
  faviconBadge: true,
  inAppToast: true,
  webPush: true,
  sound: false,
  quietStart: null,
  quietEnd: null,
}

const emptySummary: UnreadSummary = {
  unreadMessages: 0,
  unreadConversations: 0,
  unreadNotifications: 0,
  pendingCases: 0,
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const output = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; ++i) output[i] = rawData.charCodeAt(i)
  return output
}

function playSoftChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(587.33, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14)
    gain.gain.setValueAtTime(0.05, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.36)
    setTimeout(() => void ctx.close().catch(() => {}), 500)
  } catch {
    /* audio blocked by autoplay policy */
  }
}

type NotificationContextValue = {
  summary: UnreadSummary
  notifications: NotificationItem[]
  preferences: NotificationPreferences
  pushConfigured: boolean
  pushSupported: boolean
  pushPermission: NotificationPermission | 'unsupported'
  pushSubscribed: boolean
  devices: PushDevice[]
  toast: ToastState | null
  dismissToast: () => void
  permissionOpen: boolean
  openPermissionPrompt: () => void
  closePermissionPrompt: () => void
  setPageTitle: (title?: string) => void
  markRead: (id: string) => Promise<void>
  markAllRead: () => Promise<void>
  updatePreferences: (next: NotificationPreferences) => Promise<void>
  enableWebPush: () => Promise<string>
  disableWebPush: () => Promise<void>
  sendTestPush: () => Promise<string>
  broadcastSync: (kind: string) => void
  refreshNow: () => void
}

const NotificationContext = createContext<NotificationContextValue | null>(null)

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const { cases, consultation } = useDemo()
  const studio = /^\/teacher(?:\/|$)/.test(pathname)
  const isTeacher = consultation.account?.role === 'teacher'
  const mode: 'teacher' | 'student' = studio && isTeacher ? 'teacher' : 'student'
  const enabled = liveConsultation && (mode === 'student' || isTeacher)
  const prefix = mode === 'teacher' ? '' : '/guest'

  const [pageTitle, setPageTitle] = useState<string | undefined>(undefined)
  const [summary, setSummary] = useState<UnreadSummary>(emptySummary)
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [preferences, setPreferences] = useState<NotificationPreferences>(defaultPrefs)
  const [pushConfigured, setPushConfigured] = useState(false)
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null)
  const [pushSubscribed, setPushSubscribed] = useState(false)
  const [devices, setDevices] = useState<PushDevice[]>([])
  const [permissionOpen, setPermissionOpen] = useState(false)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [localRev, setLocalRev] = useState(0)

  const seenNotifIds = useRef<Set<string>>(new Set())
  const initialized = useRef(false)
  const channelRef = useRef<BroadcastChannel | null>(null)

  const pushSupported =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window

  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    pushSupported ? Notification.permission : 'unsupported',
  )

  const refreshNow = useCallback(() => {
    setLocalRev(v => v + 1)
    consultation.reload()
  }, [consultation])

  const broadcastSync = useCallback((kind: string) => {
    try {
      channelRef.current?.postMessage({ kind, ts: Date.now() })
    } catch {
      /* BroadcastChannel unavailable */
    }
  }, [])

  // Multi-tab BroadcastChannel listener
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const bc = new BroadcastChannel('echorical-sync')
    channelRef.current = bc
    bc.onmessage = (event) => {
      if (event.data?.kind === 'logout') {
        setSummary(emptySummary)
        setNotifications([])
        setToast(null)
        seenNotifIds.current.clear()
        initialized.current = false
        void consultation.checkSession()
        return
      }
      setLocalRev(v => v + 1)
      consultation.reload()
    }
    return () => {
      bc.close()
      channelRef.current = null
    }
  }, [consultation])

  // Check push config & existing SW subscription
  useEffect(() => {
    if (!liveConsultation) return
    let active = true
    void api<{ configured: boolean; publicKey: string | null }>('/push/config')
      .then(cfg => {
        if (!active) return
        setPushConfigured(cfg.configured)
        setVapidPublicKey(cfg.publicKey)
      })
      .catch(() => {})
    if (pushSupported) {
      void navigator.serviceWorker
        .getRegistration('/sw.js')
        .then(reg => reg?.pushManager.getSubscription())
        .then(sub => {
          if (active) setPushSubscribed(Boolean(sub))
        })
        .catch(() => {})
    }
    return () => {
      active = false
    }
  }, [pushSupported, mode])

  // Load preferences and devices
  useEffect(() => {
    if (!enabled) return
    let active = true
    void Promise.all([
      api<NotificationPreferences>(`${prefix}/notification-preferences`).catch(() => defaultPrefs),
      api<{ devices: PushDevice[] }>(`${prefix}/push/devices`).catch(() => ({ devices: [] })),
    ]).then(([prefs, dev]) => {
      if (!active) return
      setPreferences(prefs)
      setDevices(dev.devices)
    })
    return () => {
      active = false
    }
  }, [enabled, prefix, localRev])

  // Sync unread summary + notifications from backend
  useConsultationSync({
    enabled,
    scope: `global-notif:${mode}:${consultation.revision}:${localRev}`,
    intervalMs: 8000,
    read: () =>
      Promise.all([
        api<UnreadSummary>(`${prefix}/unread-summary`),
        api<{ notifications: NotificationItem[]; unreadCount: number }>(`${prefix}/notifications`),
      ]),
    receive: ([nextSummary, notifData]) => {
      setSummary(nextSummary)
      setNotifications(notifData.notifications)

      if (!initialized.current) {
        for (const item of notifData.notifications) seenNotifIds.current.add(item.id)
        initialized.current = true
        return
      }

      const fresh = notifData.notifications.find(item => !item.readAt && !seenNotifIds.current.has(item.id))
      for (const item of notifData.notifications) seenNotifIds.current.add(item.id)
      if (fresh && preferences.inAppToast) {
        if (preferences.sound) playSoftChime()
        const isTeacherNotif = mode === 'teacher'
        const supportRoute=supportNotificationRoute(fresh,isTeacherNotif)
        setToast({
          id: fresh.id,
          important: fresh.type === 'URGENT_SUPPORT_RECEIVED' || fresh.type === 'URGENT_SUPPORT_REMINDER' || fresh.type === 'SAFETY_REVIEW_REQUIRED',
          title: fresh.appointmentId || supportRoute ? fresh.title : isTeacherNotif ? 'Có một thư mới cần tiếp nhận.' : 'Bạn có một lời hồi âm mới.',
          actionLabel: fresh.appointmentId ? 'Xem cuộc hẹn' : isTeacherNotif ? 'Xem hồ sơ' : 'Mở hộp thư',
          to: supportRoute ?? (fresh.caseCode
            ? isTeacherNotif
              ? `/teacher/cases/${fresh.caseCode}`
              : `/inbox/${fresh.caseCode}`
            : (isTeacherNotif ? '/teacher/appointments/' : '/appointments/') + (fresh.appointmentId??'')),
        })
      }
    },
  })

  // Fallback unread calculation in demo mode
  const effectiveUnread = useMemo(() => {
    if (liveConsultation) return summary.unreadMessages
    if (studio) {
      return cases.filter(c => c.status === 'pending').length
    }
    return cases.reduce((sum, c) => sum + (c.unreadCount ?? (c.unread ? 1 : 0)), 0)
  }, [cases, studio, summary.unreadMessages])

  // Unified document.title + Dynamic Favicon manager
  useEffect(() => {
    const countForTab = preferences.tabBadge ? effectiveUnread : 0
    document.title = formatTabTitle(pageTitle, studio, countForTab)
  }, [effectiveUnread, pageTitle, preferences.tabBadge, studio])

  useEffect(() => {
    const countForIcon = preferences.faviconBadge ? effectiveUnread : 0
    void updateFaviconBadge(countForIcon)
  }, [effectiveUnread, preferences.faviconBadge])

  // Reset private state on teacher logout
  const prevAccountRef = useRef(consultation.account)
  useEffect(() => {
    if (prevAccountRef.current && !consultation.account) {
      setSummary(emptySummary)
      setNotifications([])
      setToast(null)
      seenNotifIds.current.clear()
      initialized.current = false
      broadcastSync('logout')
      if (pushSupported && pushSubscribed) {
        void navigator.serviceWorker
          .getRegistration('/sw.js')
          .then(reg => reg?.pushManager.getSubscription())
          .then(async sub => {
            if (sub) {
              await sub.unsubscribe().catch(() => {})
              setPushSubscribed(false)
            }
          })
          .catch(() => {})
      }
    }
    prevAccountRef.current = consultation.account
  }, [broadcastSync, consultation.account, pushSubscribed, pushSupported])

  async function markRead(id: string) {
    await api<void>(`${prefix}/notifications/${id}/read`, 'PATCH')
    setLocalRev(v => v + 1)
    broadcastSync('notif-read')
  }

  async function markAllRead() {
    await api<void>(`${prefix}/notifications/read-all`, 'POST')
    setLocalRev(v => v + 1)
    broadcastSync('notif-read-all')
  }

  async function updatePreferences(next: NotificationPreferences) {
    if (mode === 'student') await ensureGuestSession()
    const saved = await api<NotificationPreferences>(`${prefix}/notification-preferences`, 'PUT', next)
    setPreferences(saved)
    broadcastSync('prefs')
  }

  async function enableWebPush(): Promise<string> {
    if (!pushSupported) return 'Trình duyệt hiện tại chưa hỗ trợ Web Push.'
    const perm = Notification.permission==='default' ? await Notification.requestPermission() : Notification.permission
    setPushPermission(perm)
    if (perm === 'denied') {
      return 'Trình duyệt đang chặn thông báo. Hãy bật lại quyền thông báo trong cài đặt trang web trên trình duyệt.'
    }
    if (perm !== 'granted') return 'Bạn chưa cấp quyền thông báo.'
    if (!pushConfigured || !vapidPublicKey) {
      return 'Đã cấp quyền trên trình duyệt. Máy chủ chưa cấu hình VAPID key nên chưa thể gửi Push nền.'
    }
    if (mode === 'student') await ensureGuestSession()
    const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
    await navigator.serviceWorker.ready
    let sub = await reg.pushManager.getSubscription()
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      })
    }
    const json = sub.toJSON()
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      throw new Error('Không đọc được khóa đăng ký Push từ trình duyệt.')
    }
    await api<void>(`${prefix}/push/subscribe`, 'POST', {
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
      deviceLabel: navigator.userAgent.includes('Edg') ? 'Microsoft Edge' : navigator.userAgent.includes('Chrome') ? 'Google Chrome' : 'Trình duyệt',
    })
    setPushSubscribed(true)
    setLocalRev(v => v + 1)
    return 'Đã bật thông báo Windows cho thiết bị này.'
  }

  async function disableWebPush() {
    if (!pushSupported) return
    const reg = await navigator.serviceWorker.getRegistration('/sw.js')
    const sub = await reg?.pushManager.getSubscription()
    if (sub) {
      await api<void>(`${prefix}/push/unsubscribe`, 'POST', { endpoint: sub.endpoint }).catch(() => {})
      await sub.unsubscribe().catch(() => {})
    }
    setPushSubscribed(false)
    setLocalRev(v => v + 1)
  }

  async function sendTestPush(): Promise<string> {
    if (mode === 'student') await ensureGuestSession()
    const res = await api<{ sent: number; configured: boolean; suppressed?: boolean }>(`${prefix}/push/test`, 'POST')
    if (!res.configured) return 'Máy chủ chưa cấu hình VAPID key để gửi Web Push.'
    if (res.sent === 0) return 'Chưa có thiết bị nào đang bật nhận Web Push.'
    return `Đã gửi thông báo thử tới ${res.sent} thiết bị.`
  }

  const value: NotificationContextValue = {
    summary,
    notifications,
    preferences,
    pushConfigured,
    pushSupported,
    pushPermission,
    pushSubscribed,
    devices,
    toast,
    dismissToast: () => setToast(null),
    permissionOpen,
    openPermissionPrompt: () => setPermissionOpen(true),
    closePermissionPrompt: () => setPermissionOpen(false),
    setPageTitle,
    markRead,
    markAllRead,
    updatePreferences,
    enableWebPush,
    disableWebPush,
    sendTestPush,
    broadcastSync,
    refreshNow,
  }

  return (
    <NotificationContext.Provider value={value}>
      {children}
      <NotificationPermissionDialog mode={mode} />
      <NotificationToast />
    </NotificationContext.Provider>
  )
}

export function useNotifications() {
  const ctx = useContext(NotificationContext)
  if (!ctx) throw new Error('NotificationProvider is required')
  return ctx
}

function NotificationPermissionDialog({ mode }: { mode: 'student' | 'teacher' }) {
  const { permissionOpen, closePermissionPrompt, enableWebPush, pushPermission } = useNotifications()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')

  if (!permissionOpen) return null

  const isTeacher = mode === 'teacher'
  return (
    <Dialog
      title={isTeacher ? 'Nhận thông báo khi có thư mới.' : 'Đừng bỏ lỡ những lời hồi âm.'}
      onClose={closePermissionPrompt}
    >
      <div className="stack">
        <div className="notice">
          <BellRing size={19} aria-hidden="true" />
          <span>
            {isTeacher
              ? 'Bật thông báo để nhận biết khi học sinh gửi tâm sự, gửi lời hồi âm hoặc yêu cầu tư vấn.'
              : 'Bật thông báo để nhận lời hồi âm từ giáo viên ngay cả khi bạn đang sử dụng một ứng dụng khác, nếu thiết bị hỗ trợ.'}
          </span>
        </div>
        {pushPermission === 'denied' && (
          <p className="field-error" role="alert">
            Trình duyệt đang chặn quyền thông báo. Bạn có thể mở lại quyền trong biểu tượng ổ khóa trên thanh địa chỉ.
          </p>
        )}
        {status && <p role="status">{status}</p>}
        <div className="actions">
          <button
            type="button"
            className="button primary"
            disabled={busy || pushPermission==='denied'}
            onClick={() => {
              setBusy(true)
              setStatus('')
              void enableWebPush()
                .then(msg => {
                  setStatus(msg)
                  if (Notification.permission === 'granted') {
                    setTimeout(closePermissionPrompt, 900)
                  }
                })
                .catch(err => setStatus(actionError(err)))
                .finally(() => setBusy(false))
            }}
          >
            <Bell size={16} aria-hidden="true" /> {busy ? 'Đang kích hoạt…' : 'Bật thông báo'}
          </button>
          <button type="button" className="button secondary" disabled={busy} onClick={closePermissionPrompt}>
            Để sau
          </button>
        </div>
      </div>
    </Dialog>
  )
}

function NotificationToast() {
  const { toast, dismissToast } = useNotifications()
  const navigate = useNavigate()
  const dismiss = useEffectEvent(dismissToast)

  useEffect(() => {
    if (!toast || toast.important) return
    const timer = window.setTimeout(() => dismiss(), 6500)
    return () => window.clearTimeout(timer)
  }, [toast])

  if (!toast) return null

  return (
    <aside key={toast.id} className="cg-toast paper" role="status" aria-live="polite">
      <div className="cg-toast-body">
        <Mail size={18} aria-hidden="true" />
        <div>
          <strong>{toast.title}</strong>
        </div>
        <button type="button" className="icon-button" aria-label="Đóng thông báo" onClick={dismissToast}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="actions">
        <button
          type="button"
          className="button primary"
          onClick={() => {
            const target = toast.to
            dismissToast()
            navigate(target)
          }}
        >
          {toast.actionLabel}
        </button>
      </div>
    </aside>
  )
}

export function NotificationSettings() {
  const {
    preferences,
    updatePreferences,
    pushSupported,
    pushConfigured,
    pushPermission,
    pushSubscribed,
    devices,
    enableWebPush,
    disableWebPush,
    sendTestPush,
  } = useNotifications()
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [quietStart, setQuietStart] = useState(preferences.quietStart ?? '')
  const [quietEnd, setQuietEnd] = useState(preferences.quietEnd ?? '')

  useEffect(() => {
    setQuietStart(preferences.quietStart ?? '')
    setQuietEnd(preferences.quietEnd ?? '')
  }, [preferences.quietEnd, preferences.quietStart])

  if (!liveConsultation) {
    return (
      <section className="paper stack">
        <h2>Cài đặt thông báo</h2>
        <p className="muted">Cài đặt thông báo hoạt động khi kết nối với hệ thống Backend.</p>
      </section>
    )
  }

  async function toggle(key: keyof NotificationPreferences, value: boolean) {
    setBusy(true)
    setFeedback('')
    try {
      await updatePreferences({ ...preferences, [key]: value })
      setFeedback('Đã lưu tùy chọn thông báo.')
    } catch (err) {
      setFeedback(actionError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="paper stack notification-settings" aria-busy={busy}>
      <h2>Cài đặt thông báo</h2>

      <div className="stack">
        <h3>Hiển thị trên trình duyệt</h3>
        <label className="choice">
          <input
            type="checkbox"
            role="switch"
            disabled={busy}
            checked={preferences.tabBadge}
            onChange={e => void toggle('tabBadge', e.target.checked)}
          />
          Hiển thị số thư chưa đọc trên tên tab trình duyệt — ví dụ (1+)
        </label>
        <label className="choice">
          <input
            type="checkbox"
            role="switch"
            disabled={busy}
            checked={preferences.faviconBadge}
            onChange={e => void toggle('faviconBadge', e.target.checked)}
          />
          Hiển thị chấm số trên biểu tượng tab (Favicon)
        </label>
        <label className="choice">
          <input
            type="checkbox"
            role="switch"
            disabled={busy}
            checked={preferences.inAppToast}
            onChange={e => void toggle('inAppToast', e.target.checked)}
          />
          Hiển thị thông báo nổi khi đang mở trang
        </label>
        <label className="choice">
          <input
            type="checkbox"
            role="switch"
            disabled={busy}
            checked={preferences.sound}
            onChange={e => void toggle('sound', e.target.checked)}
          />
          <span><Volume2 size={15} aria-hidden="true" /> Âm thanh nhẹ khi có thư mới (mặc định tắt)</span>
        </label>
      </div>

      <div className="stack">
        <h3>Thông báo Windows (Web Push)</h3>
        <p className="muted">
          Quyền trình duyệt:{' '}
          <strong>
            {pushPermission === 'granted'
              ? 'Đã cấp quyền'
              : pushPermission === 'denied'
                ? 'Đang bị chặn'
                : pushPermission === 'unsupported'
                  ? 'Không hỗ trợ'
                  : 'Chưa cấp quyền'}
          </strong>
          {!pushConfigured && ' · Máy chủ chưa cấu hình khóa VAPID'}
        </p>
        <div className="actions">
          {pushSupported && (
            pushSubscribed ? (
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={() => {
                  setBusy(true)
                  setFeedback('')
                  void disableWebPush()
                    .then(() => setFeedback('Đã tắt thông báo Windows trên thiết bị này.'))
                    .catch(err => setFeedback(actionError(err)))
                    .finally(() => setBusy(false))
                }}
              >
                Tắt Web Push trên thiết bị này
              </button>
            ) : (
              <button
                type="button"
                className="button primary"
                disabled={busy}
                onClick={() => {
                  setBusy(true)
                  setFeedback('')
                  void enableWebPush()
                    .then(msg => setFeedback(msg))
                    .catch(err => setFeedback(actionError(err)))
                    .finally(() => setBusy(false))
                }}
              >
                <Bell size={16} aria-hidden="true" /> Bật thông báo Windows
              </button>
            )
          )}
          <button
            type="button"
            className="button secondary"
            disabled={busy}
            onClick={() => {
              setBusy(true)
              setFeedback('')
              void sendTestPush()
                .then(msg => setFeedback(msg))
                .catch(err => setFeedback(actionError(err)))
                .finally(() => setBusy(false))
            }}
          >
            <Send size={15} aria-hidden="true" /> Gửi thông báo thử
          </button>
        </div>
        {devices.length > 0 && (
          <small className="muted">Thiết bị đang đăng ký: {devices.map(d => d.deviceLabel || d.endpointHash).join(', ')}</small>
        )}
      </div>

      <form
        className="stack"
        onSubmit={event => {
          event.preventDefault()
          setBusy(true)
          setFeedback('')
          void updatePreferences({
            ...preferences,
            quietStart: quietStart || null,
            quietEnd: quietEnd || null,
          })
            .then(() => setFeedback('Đã lưu khung giờ yên tĩnh.'))
            .catch(err => setFeedback(actionError(err)))
            .finally(() => setBusy(false))
        }}
      >
        <h3>Giờ yên tĩnh (Quiet Hours — giờ Việt Nam)</h3>
        <div className="actions">
          <label className="field">
            Từ giờ
            <input type="time" value={quietStart} onChange={e => setQuietStart(e.target.value)} />
          </label>
          <label className="field">
            Đến giờ
            <input type="time" value={quietEnd} onChange={e => setQuietEnd(e.target.value)} />
          </label>
          <button type="submit" className="button secondary" disabled={busy}>
            <Check size={15} aria-hidden="true" /> Lưu giờ yên tĩnh
          </button>
        </div>
      </form>

      {feedback && <p role="status">{feedback}</p>}
    </section>
  )
}
