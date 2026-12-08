import { useLayoutEffect, useState, type ReactNode } from 'react'
import { desktopMotionQuery, MotionPreferenceContext, reducedMotionQuery, type MotionLevel, type MotionSelection } from './preference'

const storageKey = 'echorical.motion'

function storedSelection(): MotionSelection {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved === 'gentle' || saved === 'minimal') return saved
  } catch { /* Preferences still work for the current session. */ }
  return 'fluid'
}

export function MotionProvider({children}: {children: ReactNode}) {
  const [selection, setSelection] = useState(storedSelection)
  const [systemReduced, setSystemReduced] = useState(() => matchMedia(reducedMotionQuery).matches)
  const [desktop, setDesktop] = useState(() => matchMedia(desktopMotionQuery).matches)
  const level: MotionLevel = systemReduced || selection === 'minimal' ? 'reduce' : selection === 'gentle' ? 'gentle' : 'full'

  useLayoutEffect(() => {
    const reduce = matchMedia(reducedMotionQuery)
    const pointer = matchMedia(desktopMotionQuery)
    const sync = () => {setSystemReduced(reduce.matches);setDesktop(pointer.matches)}
    sync()
    reduce.addEventListener('change', sync)
    pointer.addEventListener('change', sync)
    return () => {
      reduce.removeEventListener('change', sync)
      pointer.removeEventListener('change', sync)
    }
  }, [])
  useLayoutEffect(() => {
    document.documentElement.dataset.motion = level
    document.documentElement.dataset.ambient = level === 'reduce' ? 'off' : level === 'full' && desktop ? 'full' : 'gentle'
  }, [level, desktop])
  useLayoutEffect(() => {
    try { localStorage.setItem(storageKey, selection) } catch { /* Storage is optional. */ }
  }, [selection])

  return <MotionPreferenceContext.Provider value={{level, selection, setSelection, systemReduced}}>{children}</MotionPreferenceContext.Provider>
}
