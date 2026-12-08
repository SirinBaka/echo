import { createContext, useContext } from 'react'

export const reducedMotionQuery = '(prefers-reduced-motion: reduce)'
export const desktopMotionQuery = '(min-width: 900px) and (hover: hover) and (pointer: fine)'
export type MotionLevel = 'reduce' | 'gentle' | 'full'
export type MotionSelection = 'fluid' | 'gentle' | 'minimal'

export const MotionPreferenceContext = createContext<{
  level: MotionLevel
  selection: MotionSelection
  setSelection: (selection: MotionSelection) => void
  systemReduced: boolean
}>({level: 'full', selection: 'fluid', setSelection: () => {}, systemReduced: false})

export function useMotionPreference() {
  return useContext(MotionPreferenceContext)
}
