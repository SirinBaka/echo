import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../app/theme'

export function ThemeControl({className = '', showLabel = false}: {className?: string; showLabel?: boolean}) {
  const {theme, toggle} = useTheme()
  const moonlit = theme === 'moonlit'
  const Icon = moonlit ? Sun : Moon
  const label = moonlit ? 'Chuyển sang Healing Garden' : 'Chuyển sang Moonlit Garden'

  return <button type="button" className={(showLabel ? 'button secondary' : 'icon-button') + ' theme-control ' + className}
    aria-label={label} data-tooltip={showLabel ? undefined : label} onClick={toggle}>
    <Icon className="theme-icon" size={19} strokeWidth={1.65} aria-hidden="true"/>
    {showLabel && label}
  </button>
}
