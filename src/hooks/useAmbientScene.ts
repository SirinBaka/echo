import { useEffect, useRef, useState } from 'react'
import { useMotionPreference } from '../motion/preference'
import { useInViewport } from './useInViewport'
import { usePointerOffset } from './usePointerOffset'

export function useAmbientScene() {
  const ref = useRef<HTMLDivElement>(null)
  const inViewport = useInViewport(ref)
  const {level} = useMotionPreference()
  const [visible, setVisible] = useState(() => !document.hidden)
  const running = inViewport && visible && level !== 'reduce'
  const {move:followWind, reset:resetWind} = usePointerOffset<HTMLDivElement>(running && level === 'full', 'wind', 8, 6)

  useEffect(() => {
    const sync = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [])
  return {ref, running, followWind, resetWind, level}
}
