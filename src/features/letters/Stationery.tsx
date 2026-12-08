import { useId } from 'react'
import type { EnvelopeState, EnvelopeVariant } from './letterData'

const sprigs = {
  sage: 'M1 65C21 49 34 28 43 5m-36 54C22 61 28 52 30 45 19 43 13 50 7 59m11-13C5 41 7 31 9 27c10 3 13 12 9 19m7-9c12 1 23-5 25-14-11-1-20 5-25 14m7-13C27 20 26 10 31 3c7 6 9 14 1 21m7-7C50 17 57 10 57 3 48 4 41 10 39 17',
  rose: 'M7 66C23 50 31 31 32 13m-14 41c10 0 18-5 22-13-9 0-17 3-22 13m7-13C15 36 12 29 13 23c8 1 14 8 12 18m7-28c-6 0-10-6-6-10 3-2 6-1 7 2 2-5 7-5 9-2 3 4-3 10-10 10',
  sand: 'M6 67C25 54 39 28 43 7m-22 48C7 50 7 42 9 37c8 2 14 9 12 18m6-8c14-2 25-10 27-18-12 0-23 8-27 18m7-11C24 25 28 13 30 12c8 5 8 13 4 24',
  ivory: 'M6 67C23 54 32 34 34 17m-18 40C11 46 9 38 13 35c7 5 8 14 3 22m13-14c11-3 16-11 15-18-8 2-15 9-15 18m4-26c-4 1-11-3-10-7 1-4 5-4 8-2-1-6 4-9 7-6 4 3 1 9-5 15',
  blue: 'M5 67C19 51 38 36 41 9m-25 47C6 52 5 42 8 38c7 2 12 9 8 18m9-10c11 0 22-9 25-19-11 2-19 9-25 19m10-17c-9-3-11-14-7-19 7 2 12 10 7 19',
} satisfies Record<EnvelopeVariant, string>

function PressedSprig({variant = 'sage', transform, className}: {variant?: EnvelopeVariant; transform?: string; className?: string}) {
  return <g transform={transform}><path className={className} d={sprigs[variant]} fill="var(--bl-plant-fill)" stroke="var(--bl-plant)" strokeWidth=".85" strokeLinecap="round" strokeLinejoin="round"/></g>
}

export function WaxSeal({variant = 'sage', transform}: {variant?: EnvelopeVariant; transform?: string}) {
  return <g className="bl-wax" transform={transform}>
    <path className="bl-wax-shadow" d="M0-20c7-1 10 2 15 5 4 3 6 8 6 14 1 5-2 11-6 15-4 5-10 7-16 6-7 1-10-2-14-6-4-3-5-8-5-13-1-6 1-11 5-16 3-4 9-4 15-5Z" transform="translate(0 2)"/>
    <path className="bl-wax-body" d="M0-20c7-1 10 2 15 5 4 3 6 8 6 14 1 5-2 11-6 15-4 5-10 7-16 6-7 1-10-2-14-6-4-3-5-8-5-13-1-6 1-11 5-16 3-4 9-4 15-5Z"/>
    <circle className="bl-wax-rim" cx=".3" cy="-.5" r="14" fill="none" strokeWidth=".85"/>
    <path className="bl-wax-emboss" d={sprigs[variant]} transform="translate(-8 -10) scale(.29)" fill="none" strokeWidth="3.1" strokeLinecap="round"/>
  </g>
}

export function BotanicalStamp({variant = 'sage', transform}: {variant?: EnvelopeVariant; transform?: string}) {
  return <g transform={transform} className="bl-stamp">
    <rect className="bl-stamp-stock" width="39" height="46" rx="2" strokeWidth="2" strokeDasharray="1.1 2.45"/>
    <rect className="bl-stamp-frame" x="4" y="4" width="31" height="38" rx="1" fill="none" strokeWidth=".75"/>
    <path d="M9 33h21m-19 3h17" stroke="var(--bl-plant)" strokeWidth=".5" opacity=".5"/>
    <PressedSprig variant={variant} transform="translate(10 7) scale(.35)"/>
  </g>
}

export function EnvelopeIllustration({variant, state, opening = false}: {variant: EnvelopeVariant; state: EnvelopeState; opening?: boolean}) {
  const open = state === 'read' || opening
  return <svg className={'bl-envelope bl-variant-' + variant + (open ? ' bl-envelope--open' : '') + (opening ? ' bl-envelope--opening' : '')}
    viewBox="0 0 330 178" aria-hidden="true" focusable="false">
    <ellipse className="bl-envelope-shadow" cx="165" cy="155" rx="134" ry="13"/>
    <g className="bl-envelope-body">
      <g className="bl-envelope-back"><path d="M43 64 156 20q8-4 17 0l114 44Z" className="bl-envelope-fold"/><rect x="43" y="61" width="244" height="88" rx="4" className="bl-envelope-fold"/></g>
      <g className="bl-envelope-letter"><rect x="67" y="36" width="197" height="78" rx="2" className="bl-envelope-insert"/>
        <path d="M86 56h77m-77 7h63m-63 7h81" className="bl-letter-lines" fill="none" strokeWidth="1" strokeLinecap="round"/>
        <PressedSprig variant={variant} transform="translate(215 46) scale(.45)"/>
      </g>
      <rect className="bl-envelope-front" x="43" y="61" width="244" height="88" rx="4"/>
      <path className="bl-envelope-seams" d="m45 146 97-60m143 60-96-60m-143 58h239" fill="none" strokeWidth=".85"/>
      <path className="bl-envelope-flap" d="M45 63h240l-104 57q-14 7-26 0Z"/>
      <g className="bl-envelope-seal"><WaxSeal variant={variant} transform="translate(165 117) scale(.71)"/></g>
      <g className="bl-envelope-leaf"><PressedSprig variant={variant} transform="translate(65 105) rotate(21) scale(.42)"/></g>
      <BotanicalStamp variant={variant} transform="translate(247 73) rotate(3) scale(.66)"/>
    </g>
  </svg>
}

export function LettersStillLife({empty = false}: {empty?: boolean}) {
  const id = useId()
  return <svg className={'bl-still-life' + (empty ? ' bl-still-life--empty' : '')} viewBox="0 0 560 352" aria-hidden="true" focusable="false">
    <defs><radialGradient id={id}><stop stopColor="var(--bl-light)"/><stop offset="100%" stopColor="var(--bl-light)" stopOpacity="0"/></radialGradient></defs>
    <ellipse cx="305" cy="173" rx="226" ry="161" fill={`url(#${id})`} opacity=".65"/>
    <path className="bl-art-moon" d="M415 43c-18 23-4 44 22 42-10 13-29 15-42 4-15-12-11-36 20-46Z" opacity=".34"/>
    <ellipse className="bl-envelope-shadow" cx="293" cy="297" rx="177" ry="18"/>
    <g className="bl-variant-sage" transform="rotate(13 312 172)">
      <rect x="181" y="88" width="234" height="157" rx="3" className="bl-envelope-fold"/>
      <path d="m184 91 105 75q10 8 20 0l103-75M184 241l109-69m120 69-111-69" className="bl-envelope-seams" fill="none"/>
    </g>
    <g className="bl-variant-ivory" transform="rotate(-14 243 161)">
      <rect x="128" y="64" width="216" height="180" rx="4" className="bl-envelope-insert"/>
      <path d="M155 101h101m-101 10h126m-126 10h84m-84 19h127m-127 10h111m-111 10h78" className="bl-letter-lines" fill="none" strokeWidth="1.1" strokeLinecap="round"/>
      <PressedSprig variant="rose" transform="translate(273 99) rotate(9) scale(.91)"/>
    </g>
    {empty && <g className="bl-variant-sage" transform="rotate(-5 322 262)">
      <path className="bl-envelope-fold" d="M122 235 167 200h280l-21 35Z"/>
      <rect className="bl-envelope-front" x="122" y="235" width="304" height="66" rx="4"/>
      <path className="bl-envelope-fold" d="m426 235 21-35v61l-21 39Z"/>
      <path className="bl-envelope-seams" d="M127 247h292m-289 46h288" fill="none"/>
    </g>}
    <g className={empty ? 'bl-variant-ivory' : 'bl-variant-sand'} transform={empty ? 'translate(20 -17) rotate(-7 307 226) scale(.96)' : 'rotate(4 307 226)'}>
      <rect x="164" y="157" width="270" height="132" rx="5" className="bl-envelope-front"/>
      <path d="m169 285 121-90m139 90-119-90" className="bl-envelope-seams" fill="none" strokeWidth="1"/>
      <path d="M168 160h262l-115 78q-17 11-32 0Z" className="bl-envelope-flap"/>
      <WaxSeal variant="rose" transform="translate(299 232) scale(1.1)"/>
      <BotanicalStamp variant="sage" transform="translate(380 174) rotate(-3)"/>
    </g>
    <PressedSprig variant="sage" transform="translate(88 279) rotate(-37) scale(1.8)"/>
    <PressedSprig variant="blue" transform="translate(418 277) rotate(20) scale(1.04)"/>
    <path d="M83 154h14m-7-7v14m340-42h12m-6-6v12m38 92h13m-6-6v12" stroke="var(--bl-gold)" strokeWidth="1" opacity=".48"/>
  </svg>
}
