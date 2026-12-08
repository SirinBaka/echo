import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { prefersReducedMotion } from './motionPreference'

type ThemePreference = 'healing' | 'moonlit' | 'system'
type GardenTheme = Exclude<ThemePreference, 'system'>
const key = 'echorical.theme'
const darkQuery = '(prefers-color-scheme: dark)'
const colors = { healing: '#F7F5EF', moonlit: '#14251D' }
export const heroSizes = '(max-width: 730px) min(100vw - 40px, 425px), (max-width: 1280px) 44vw, 565px'

export function heroSource(theme: GardenTheme) {
  const art = theme === 'moonlit' ? 'hero-moonlit' : 'hero-garden'
  return { src: '/' + art + '-540.webp', srcSet: '/' + art + '-540.webp 540w, /' + art + '-1080.webp 1080w' }
}

function readPreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(key)
    if (saved === 'healing' || saved === 'moonlit') return saved
  } catch { /* System theme is available without storage. */ }
  return 'system'
}
function resolveTheme(preference: ThemePreference, dark = window.matchMedia(darkQuery).matches): GardenTheme {
  return preference === 'system' ? (dark ? 'moonlit' : 'healing') : preference
}
function applyTheme(theme: GardenTheme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors[theme])
}

const ThemeContext = createContext<{ theme: GardenTheme; toggle: () => void } | null>(null)
export function ThemeProvider({children}: {children: ReactNode}) {
  const [initialPreference] = useState(readPreference)
  const [theme, setTheme] = useState(() => resolveTheme(initialPreference))
  const current = useRef(initialPreference)
  const changeId = useRef(0)

  useEffect(() => {
    const system = window.matchMedia(darkQuery)
    function onSystemChange() {
      if (current.current !== 'system') return
      const next = resolveTheme('system', system.matches)
      applyTheme(next)
      setTheme(next)
    }
    system.addEventListener('change', onSystemChange)
    return () => system.removeEventListener('change', onSystemChange)
  }, [])

  async function toggle() {
    const next = resolveTheme(current.current) === 'moonlit' ? 'healing' : 'moonlit'
    const id = ++changeId.current
    current.current = next
    try { localStorage.setItem(key, next) } catch { /* The current tab can still change theme. */ }

    if (next !== theme && document.querySelector('.hero-art img')) {
      // Decode the destination illustration before swapping the surrounding palette.
      if (document.querySelector('.living-terrarium')) {
        await Promise.all(['scene', 'jar'].map(layer => {
          const image = new Image()
          image.src = '/terrarium-' + next + '-' + layer + '.svg'
          return image.decode().catch(() => {})
        }))
      } else {
        const source = heroSource(next)
        const image = new Image()
        image.sizes = heroSizes
        image.srcset = source.srcSet
        image.src = source.src
        await image.decode().catch(() => {})
      }
    }
    if (id !== changeId.current) return

    function commit() {
      if (id !== changeId.current) return
      applyTheme(next)
      setTheme(next)
    }
    if (next === theme || prefersReducedMotion() || !document.startViewTransition ||
      document.documentElement.dataset.motion !== 'full' ||
      !/^(\/|\/about|\/library(?:\/[a-z-]+)?)$/.test(location.pathname) ||
      document.querySelector('dialog[open],.cg-notif-popover:not([hidden]),.cg-toast')) {
      commit()
    } else {
      const transition = document.startViewTransition(() => flushSync(commit))
      // An interrupted snapshot does not prevent the preference from being applied.
      void transition.ready.catch(() => {})
    }
  }

  return <ThemeContext.Provider value={{theme, toggle}}>{children}</ThemeContext.Provider>
}
export function useTheme() {
  const value = useContext(ThemeContext)
  if (!value) throw new Error('ThemeProvider is required')
  return value
}
