import type { ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { RouteMotionLink } from './RouteMotionLink'
import { useMotionPreference } from '../motion/preference'
import { usePointerOffset } from '../hooks/usePointerOffset'

export function MagneticButton({to, children}: {to: string; children: ReactNode}) {
  const {level} = useMotionPreference()
  const {move, reset} = usePointerOffset<HTMLAnchorElement>(level === 'full', 'magnet', 4, 4)
  return <RouteMotionLink className="button primary magnetic-button" to={to} warmRoute={() => { void import('../pages/JarsPages').catch(() => {}) }} onPointerMove={move} onPointerLeave={reset} onPointerCancel={reset}>
    <span className="magnetic-content">{children}<ArrowRight className="button-arrow" size={17} aria-hidden="true"/></span>
  </RouteMotionLink>
}
