import { useEffect, useRef, type PointerEvent } from 'react'
import { desktopMotionQuery } from '../motion/preference'

export function usePointerOffset<T extends HTMLElement>(enabled: boolean, name: string, maxX: number, maxY: number) {
  const frame = useRef(0)
  const pointer = useRef<{target: T; x: number; y: number} | null>(null)

  function reset() {
    cancelAnimationFrame(frame.current)
    frame.current = 0
    const target = pointer.current?.target
    target?.style.removeProperty('--' + name + '-x')
    target?.style.removeProperty('--' + name + '-y')
    pointer.current = null
  }

  useEffect(() => {
    const onVisibility = () => { if (document.hidden) reset() }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      reset()
    }
  }, [enabled, name])

  function move(event: PointerEvent<T>) {
    if (!enabled || event.pointerType !== 'mouse' || document.hidden || !matchMedia(desktopMotionQuery).matches) return
    pointer.current = {target: event.currentTarget, x: event.clientX, y: event.clientY}
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      if (!pointer.current) return
      const {target, x, y} = pointer.current
      const bounds = target.getBoundingClientRect()
      if (!bounds.width || !bounds.height) return
      const position = (point: number, start: number, length: number) => Math.max(-1, Math.min(1, (point - start) / length * 2 - 1))
      target.style.setProperty('--' + name + '-x', position(x, bounds.left, bounds.width) * maxX + 'px')
      target.style.setProperty('--' + name + '-y', position(y, bounds.top, bounds.height) * maxY + 'px')
    })
  }

  return {move, reset}
}
