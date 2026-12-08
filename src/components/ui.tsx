import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ChevronRight, Info, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { demoWarning, statuses, type CaseStatus } from '../data/demo'
import { Envelope } from './Botanical'
import { prefersReducedMotion } from '../app/motionPreference'
import { duration } from '../motion/tokens'

export function ButtonLink({to, children, secondary = false, arrow = false}: {to: string; children: ReactNode; secondary?: boolean; arrow?: boolean}) {
  return <Link className={'button ' + (secondary ? 'secondary' : 'primary')} to={to}>{children}{arrow && <ArrowRight className="button-arrow" size={17}/>}</Link>
}
export function TextLink({to, children, back = false}: {to: string; children: ReactNode; back?: boolean}) {
  return <Link className="text-link" to={to}>{back && <ArrowLeft size={17}/>} {children} {!back && <ArrowRight size={17}/>}</Link>
}
export function Breadcrumb({items}: {items: Array<{label: string; to?: string}>}) {
  return <nav aria-label="Đường dẫn" className="breadcrumbs"><Link to="/">Trang chủ</Link>{items.map(item => <span key={item.label}><ChevronRight size={13}/>{item.to ? <Link to={item.to}>{item.label}</Link> : <span aria-current="page">{item.label}</span>}</span>)}</nav>
}
export function PageHeading({title, description, eyebrow, children}: {title: string; description?: string; eyebrow?: string; children?: ReactNode}) {
  return <header className="page-heading">{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{description && <p>{description}</p>}{children}</header>
}
export function DemoNotice({children = demoWarning}: {children?: ReactNode}) {
  return <div className="notice"><Info size={18}/><span>{children}</span></div>
}
export function EmptyState({title, children}: {title: string; children?: ReactNode}) {
  return <div className="empty-state"><Envelope/><h2>{title}</h2>{children}</div>
}
export function StatusLabel({status}: {status: CaseStatus}) {
  return <span className={'status status-' + status}>{statuses[status]}</span>
}
export function StatusOptions({all = true}: {all?: boolean}) {
  return <>{all && <option value="">Tất cả</option>}{Object.entries(statuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</>
}

export function MotionSubmitIcon({pending, success = false}: {pending: boolean; success?: boolean}) {
  if (success) return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" className="motion-check" aria-hidden="true">
    <path d="m5 12 4 4L19 6" pathLength="1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
  if (pending) return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" className="motion-spinner" aria-hidden="true">
    <path d="M12 3a9 9 0 1 1-9 9" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
  </svg>
  return <ArrowRight size={17} className="button-arrow" aria-hidden="true"/>
}

export function MotionPlaceholder({label}: {label: string}) {
  return <div className="motion-placeholder" role="status"><span>{label}</span></div>
}
export function Dialog({title, onClose, children, className = ''}: {title: string; onClose: () => void; children: ReactNode; className?: string}) {
  const ref = useRef<HTMLDialogElement>(null)
  const dismissTimer = useRef<number | undefined>(undefined)
  const id = useId()
  const onCloseRef = useRef(onClose)
  useLayoutEffect(() => {onCloseRef.current = onClose}, [onClose])
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const opener = document.activeElement as HTMLElement | null
    dialog.showModal()
    return () => {
      window.clearTimeout(dismissTimer.current)
      dismissTimer.current = undefined
      dialog.close()
      if (opener?.isConnected && (!document.querySelector('dialog[open]') || opener.closest('dialog[open]'))) {
        opener.focus({preventScroll: true})
      }
    }
  }, [])

  function dismiss() {
    const dialog = ref.current
    if (!dialog || dismissTimer.current !== undefined) return
    if (prefersReducedMotion() || dialog.querySelector('[aria-busy=true]')) {onClose();return}
    dialog.dataset.dismissing = ''
    dismissTimer.current = window.setTimeout(() => {
      dismissTimer.current = undefined
      delete dialog.dataset.dismissing
      onCloseRef.current()
    }, duration.fast * 1000)
  }

  return <dialog ref={ref} className={'dialog ' + className} aria-labelledby={id}
    onClose={event => {if (event.currentTarget.isConnected && !event.currentTarget.open) onClose()}}
    onCancel={event => {event.preventDefault(); dismiss()}} onClick={event => {if (event.target === event.currentTarget) dismiss()}}>
    <div className="dialog-inner">
      <header><h2 id={id}>{title}</h2><button type="button" autoFocus className="icon-button" onClick={dismiss} aria-label="Đóng"><X size={21}/></button></header>
      {children}
    </div>
  </dialog>
}
