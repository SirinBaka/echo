import { useLayoutEffect, useRef } from 'react'
import { spring } from 'motion'
import { useMotionPreference } from '../motion/preference'
import { springs } from '../motion/tokens'

const springEasings = new Map<string, KeyframeAnimationOptions>()

function springTiming(preset: keyof typeof springs) {
  const cached = springEasings.get(preset)
  if (cached) return cached
  const serialized = spring({...springs[preset], keyframes:[0, 1]}).toString()
  const separator = serialized.indexOf(' ')
  const options = CSS.supports('animation-timing-function', serialized.slice(separator + 1))
    ? {duration:parseFloat(serialized),easing:serialized.slice(separator + 1)}
    : {duration:220,easing:'cubic-bezier(.22,1,.36,1)'}
  springEasings.set(preset, options)
  return options
}

export function MotionIndicator({activeSelector, selection, underline = false}: {
  activeSelector: string
  selection: string
  underline?: boolean
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const {level} = useMotionPreference()
  useLayoutEffect(() => {
    const indicator = ref.current
    const group = indicator?.parentElement
    if (!indicator || !group) return
    const active = group.querySelector<HTMLElement>(activeSelector)
    if (!active) {
      indicator.hidden = true
      return
    }
    let animation: Animation | undefined
    let destination = ''
    function align(moving: boolean) {
      if (!group || !active || !indicator) return
      const box = active.getBoundingClientRect()
      const track = group.getBoundingClientRect()
      if (!box.width || !box.height) {indicator.hidden = true;return}
      const lineWidth = underline ? box.width * 0.8 : box.width
      const lineLeft = underline ? box.left + (box.width - lineWidth) / 2 : box.left
      const transform = 'translate(' + (lineLeft - track.left) + 'px,' + ((underline ? box.bottom - 7 : box.top) - track.top) +
        'px) scale(' + lineWidth + ',' + (underline ? 2 : box.height) + ')'
      if (destination === transform && !indicator.hidden) return
      destination = transform
      const previous = indicator.style.transform
      const wasVisible = !indicator.hidden
      animation?.cancel()
      indicator.style.transform = transform
      indicator.hidden = false
      if (moving && previous && previous !== transform && wasVisible && level !== 'reduce') {
        animation = indicator.animate({transform: [previous, transform]}, springTiming(
          level === 'gentle' ? 'snappy' : underline ? 'soft' : 'gentle'))
      }
    }
    align(true)
    function cancel() {
      if (!indicator || animation?.playState !== 'running') return
      indicator.style.transform = getComputedStyle(indicator).transform
      animation.cancel()
    }
    if (typeof ResizeObserver === 'undefined') return cancel
    const observer = new ResizeObserver(() => align(false))
    observer.observe(group)
    observer.observe(active)
    return () => {observer.disconnect();cancel()}
  }, [activeSelector, selection, underline, level])
  return <span ref={ref} className={'motion-indicator' + (underline ? ' motion-indicator-line' : '')} aria-hidden="true" hidden/>
}
