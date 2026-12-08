import { useId, type CSSProperties } from 'react'
import { heroSizes, heroSource, useTheme } from '../app/theme'
import { useAmbientScene } from '../hooks/useAmbientScene'
import { AnimatedSVG, FloatingElement } from './MotionElements'
import teacherPortrait from '../assets/teacher-portrait.jpg'

export function BotanicalLogo() {
  return <svg viewBox="0 0 48 48" aria-hidden="true"><g fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d="M17 13h14m-13 4h12m-12 0c0 4-5 5-5 10v8a4 4 0 0 0 4 4h14a4 4 0 0 0 4-4v-8c0-5-5-6-5-10M24 34V25c0-5 3-7 7-6 0 4-3 6-7 6-4 0-7-2-7-5 4-1 7 1 7 5"/><path d="M9 22l-3-1m33 1 3-1m-17-15V5"/></g></svg>
}

const greens = ['var(--art-leaf-1,#8ca172)', 'var(--art-leaf-2,#afba89)', 'var(--art-leaf-3,#647e56)', 'var(--art-leaf-4,#9aab7d)']
const petals = ['var(--art-petal-1,#e7d8ac)', 'var(--art-petal-2,#f5e9cc)', 'var(--art-petal-3,#c6cda0)', 'var(--art-petal-4,#e4b7a8)', 'var(--art-petal-5,#e1b9bb)']
type FlowerProps = { x: number; y: number; scale?: number; variant?: number }

function Leaf({ x, y, angle, size, tone = 0 }: { x: number; y: number; angle: number; size: number; tone?: number }) {
  return <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${size})`}>
    <path d="M0 0C-13-10-14-27-2-43 12-34 17-12 0 0Z" fill={greens[tone % 4]} stroke="var(--art-leaf-line,#627d55)" strokeWidth=".6"/>
    <path d="M0 0Q-1-20-2-38M0-12l-8-9M0-17l8-9M-1-24l-6-7M-1-27l5-6" fill="none" stroke="var(--art-vein,#ebead1)" strokeOpacity=".55" strokeWidth=".7"/>
  </g>
}

export function Bloom({ x, y, scale = 1, variant = 0 }: FlowerProps) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    {Array.from({length: 9}, (_, i) => <g key={i} transform={`rotate(${i * 40 + 3})`}><ellipse className="bloom-petal" style={{'--petal-order': i} as CSSProperties} cx="0" cy="-10" rx="4.4" ry={8 + i % 3} fill={petals[variant % 5]} stroke="#a58d63" strokeWidth=".48"/></g>)}
    <circle r="5.7" fill="#bd964e"/><circle r="3.4" fill="#d9b36a"/>
    <path d="M-3-1l1-2m1 5l2-1m1-4l1 2m0 2l-1 2" stroke="#8e6d39" strokeWidth=".7"/>
  </g>
}

function Branch({ x, y, angle = 0, scale = 1 }: {x: number; y: number; angle?: number; scale?: number}) {
  return <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`}>
    <path d="M0 0Q5-49-4-114M1-39l-31-15m32-6l26-21m-29-1l-25-18m23 0l17-14" fill="none" stroke="var(--art-stem,#687e53)" strokeWidth="1.6"/>
    <Leaf x={-23} y={-50} angle={-65} size={.75} tone={1}/><Leaf x={19} y={-73} angle={62} size={.83} tone={2}/>
    <Leaf x={-17} y={-92} angle={-65} size={.69} tone={3}/><Leaf x={7} y={-108} angle={56} size={.6}/>
    <Leaf x={-4} y={-112} angle={-9} size={.64} tone={1}/>
  </g>
}

export function BotanicalBranch({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 150 174" aria-hidden="true"><Branch x={76} y={164} angle={24}/><Branch x={73} y={163} angle={-25} scale={.75}/></svg>
}

export function BotanicalDivider() {
  return <svg viewBox="0 0 114 31" width="114" height="31" aria-hidden="true">
    <path d="M3 17q21 0 37-4m34 0q16 4 37 4M42 20q12 4 26-12" fill="none" stroke="var(--art-gold-line,#92a383)" strokeWidth=".85"/>
    <Leaf x={63} y={13} angle={53} size={.35}/><Leaf x={57} y={17} angle={-44} size={.29} tone={1}/>
    <Leaf x={57} y={18} angle={88} size={.36} tone={3}/>
  </svg>
}

export function AnimatedDivider({mirrored = false}: {mirrored?: boolean}) {
  return <AnimatedSVG className="story-vine" viewBox="0 0 360 76" observe>
    <g transform={mirrored ? 'translate(360 0) scale(-1 1)' : undefined}>
      <g fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round">
        <path className="story-vine-stroke" pathLength="1" d="M8 51c45-23 79-22 115-6 37 16 58 17 87-4 38-27 83-24 142-3"/>
        <path className="story-vine-stroke" pathLength="1" d="M101 37c-10-15-22-19-37-19m78 34c-14 10-27 12-44 10m78-8c12-17 20-25 36-30m29 2c10-13 24-15 36-14m-25 12c14 14 32 18 52 16"/>
      </g>
      <g className="story-vine-leaves" stroke="currentColor" strokeWidth=".8" strokeLinejoin="round">
        <path d="M80 24c-8-11-19-14-32-10 9 9 20 12 32 10Z"/>
        <path d="M116 62c-10-5-22-4-33 7 13 3 25 0 33-7Z"/>
        <path d="M189 38c3-11 11-18 25-20-4 11-13 18-25 20Z"/>
        <path d="M257 19c5-9 16-14 30-12-6 9-16 13-30 12Z"/>
        <path d="M286 38c10-1 20 3 28 11-12 2-22-3-28-11Z"/>
      </g>
    </g>
  </AnimatedSVG>
}

function GentleButterfly() {
  return <div className="gentle-butterfly" aria-hidden="true">
    <svg viewBox="0 0 32 30"><g className="butterfly-wing wing-left"><path d="M15 15C7 4 1 5 3 13c1 4 5 6 11 5-7 4-3 10 2 3Z"/></g><g className="butterfly-wing wing-right"><path d="M17 15c8-11 14-10 12-2-1 4-5 6-11 5 7 4 3 10-2 3Z"/></g><path d="m16 12 1 10" stroke="currentColor" strokeWidth="1.4"/></svg>
  </div>
}

function TerrariumPlants() {
  return <svg className="terrarium-plants" viewBox="0 0 540 530" aria-hidden="true">
    <g className="terrarium-stem stem-left">
      <path className="terrarium-main-stem" d="M268 437Q237 368 203 320m51 91q-27-17-43-48m57 74q-37-72-17-168"/>
      <Leaf x={249} y={367} angle={-62} size={.93}/><Leaf x={245} y={329} angle={41} size={.65} tone={1}/><Leaf x={232} y={365} angle={-35} size={.62} tone={3}/>
      <Bloom x={251} y={269} scale={1.46} variant={1}/><Bloom x={203} y={320} scale={.92}/><Bloom x={211} y={363} scale={.68} variant={4}/>
    </g>
    <g className="terrarium-stem stem-right">
      <path className="terrarium-main-stem" d="M268 437Q280 327 322 257m-44 131q25-42 65-50m-66 70q31-79 19-126m16 79q22-18 38-62"/>
      <Leaf x={289} y={367} angle={52} size={.97} tone={2}/><Leaf x={304} y={307} angle={65} size={.55} tone={1}/><Leaf x={313} y={378} angle={48} size={.66}/>
      <Bloom x={322} y={257} scale={1.23} variant={3}/><Bloom x={296} y={282} scale={.72}/><Bloom x={343} y={338} scale={.94} variant={1}/><Bloom x={350} y={299} scale={.48} variant={1}/>
    </g>
    <g className="terrarium-stem stem-front"><Branch x={236} y={430} angle={-33} scale={.63}/><Branch x={285} y={432} angle={28} scale={.76}/></g>
    <path className="glass-light-sweep" d="M184 310q-12 33-10 99" fill="none" stroke="var(--art-petal-2,#fff9e2)" strokeWidth="2.3" strokeLinecap="round"/>
  </svg>
}

function LivingTerrarium() {
  const {theme} = useTheme()
  const {ref, running, followWind, resetWind, level} = useAmbientScene()
  const prefix = '/terrarium-' + theme
  return <div ref={ref} className="hero-art living-terrarium" data-ambient-running={running ? '' : undefined} onPointerMove={followWind} onPointerLeave={resetWind}>
    <img className="terrarium-scene" src={prefix + '-scene.svg'} width="540" height="530" fetchPriority="high" alt="Minh họa lọ thủy tinh ôm một vườn hoa dại"/>
    <div className="terrarium-wind-layer" aria-hidden="true">
      <div className="terrarium-jar-float"><img src={prefix + '-jar.svg'} width="540" height="530" alt=""/><TerrariumPlants/></div>
    </div>
    <AmbientEnvironment moonlit={theme === 'moonlit'} immersive={level === 'full'}/>
  </div>
}

function AmbientEnvironment({moonlit, immersive}: {moonlit: boolean; immersive: boolean}) {
  return <>
    <div className="ambient-light" aria-hidden="true"/>
    {moonlit ? <svg viewBox="0 0 540 530" className="moon-fireflies" aria-hidden="true"><circle cx="128" cy="287" r="2.1"/><circle cx="404" cy="322" r="1.7"/><circle cx="361" cy="229" r="2"/><circle cx="464" cy="210" r="1.4"/></svg> : immersive && <GentleButterfly/>}
    <svg viewBox="0 0 540 530" aria-hidden="true" className="hero-leaves">
      <FloatingElement depth="near"><Leaf x={119} y={175} angle={-63} size={.64} tone={1}/></FloatingElement>
      <FloatingElement depth="far"><Leaf x={426} y={131} angle={36} size={.5} tone={3}/></FloatingElement>
      <FloatingElement><Leaf x={472} y={267} angle={68} size={.54}/></FloatingElement>
    </svg>
  </>
}

export function HeroArt({living = false}: {living?: boolean}) {
  return living ? <LivingTerrarium/> : <StillTerrarium/>
}

function StillTerrarium() {
  const {theme} = useTheme()
  const source = heroSource(theme)
  return <div className="hero-art">
    <img {...source} sizes={heroSizes}
      width="540" height="530" fetchPriority="high" alt="Minh họa lọ thủy tinh ôm một vườn hoa dại"/>
    {theme === 'moonlit' && <svg viewBox="0 0 540 530" className="moon-fireflies" aria-hidden="true"><circle cx="128" cy="287" r="2.1"/><circle cx="404" cy="322" r="1.7"/><circle cx="361" cy="229" r="2"/><circle cx="464" cy="210" r="1.4"/><circle cx="195" cy="195" r="1.2"/></svg>}
    <svg viewBox="0 0 540 530" aria-hidden="true" className="hero-leaves">
      <Leaf x={119} y={175} angle={-63} size={.64} tone={1}/>
      <Leaf x={426} y={131} angle={36} size={.5} tone={3}/>
      <Leaf x={472} y={267} angle={68} size={.54}/>
    </svg>
  </div>
}

const jarOutline = 'M52 37v12c0 6-17 9-17 23v39c0 8 7 12 14 12h48c8 0 14-4 14-12V72c0-14-17-17-17-23V37Z'

export function GlassJar({ variant = 0, open = false }: { variant?: number; open?: boolean }) {
  const id = useId()
  const glassClip = id + '-glass'
  return <svg className="jar-art" data-jar-variant={variant} data-jar-open={open ? '' : undefined} viewBox="0 0 146 140" aria-hidden="true">
    <defs><linearGradient id={id}><stop stopColor="var(--art-glass-deep,#fdfdf5)" stopOpacity=".24"/><stop offset=".22" stopColor="var(--art-glass-light,#fffef9)" stopOpacity=".81"/><stop offset=".6" stopColor="var(--art-glass-light,#fffef9)" stopOpacity=".32"/><stop offset="1" stopColor="var(--art-glass-light,#f1f4e6)" stopOpacity=".76"/></linearGradient><clipPath id={glassClip}><path d={jarOutline}/></clipPath></defs>
    <ellipse cx="73" cy="124" rx="42" ry="5" fill="#657466" opacity=".14"/>
    <path d={jarOutline} fill={`url(#${id})`} stroke="var(--art-gold-line,#758e7e)" strokeWidth="1.25"/>
    <path d="M38 111q20-8 34-3 17-8 35 3v6q-7 4-13 4H51q-10 0-13-6Z" fill={greens[variant % 4]} opacity=".47"/>
    <g className="jar-inner">
    {variant === 4 ? <g transform="rotate(-14 74 82)">
      <rect className="jar-envelope-paper" x="58" y="65" width="33" height="23" rx="2" fill="var(--art-petal-2,#fffaf0)" stroke="var(--art-gold-line,#a98579)"/>
      <rect x="53" y="67" width="43" height="29" rx="3" fill="var(--art-letter,#efd9ce)" stroke="#a98579"/>
      <path d="m54 70 21 15 20-15m-41 24 14-13m27 13L82 81" fill="none" stroke="#a98579"/><circle cx="75" cy="84" r="4" fill="#ad7c74"/>
    </g> : <>
      <path d="M73 112q-4-25 5-50m-5 48Q66 87 57 82m17 29q7-21 18-32" fill="none" stroke="var(--art-stem,#617b56)" strokeWidth="1.55"/>
      <Leaf x={70} y={99} angle={-61} size={.49} tone={variant % 4}/><Leaf x={74} y={92} angle={57} size={.52} tone={1}/>
      {variant === 1 ? <g className="jar-sprig"><Branch x={73} y={108} angle={7} scale={.36}/></g> : <>
        <g className={variant === 3 ? 'jar-companion-shoot' : undefined}><Bloom x={78} y={63} scale={.65} variant={variant === 0 ? 1 : variant}/></g>
        <g className="jar-companion-bloom jar-companion-left"><Bloom x={57} y={82} scale={.38} variant={variant}/></g>
        <g className="jar-companion-bloom"><Bloom x={92} y={79} scale={.39} variant={variant}/></g>
      </>}
    </>}
    {variant === 0 && <g transform="rotate(-12 95 90)"><g className="jar-note"><rect x="86" y="81" width="19" height="21" rx="1.5" fill="var(--art-petal-2, #fffaf0)" stroke="var(--art-gold-line, #758e7e)" strokeWidth=".65"/><path d="M90 87h10m-10 4h8m-8 4h6" stroke="var(--art-stem, #617b56)" strokeWidth=".65" strokeLinecap="round"/></g></g>}
    </g>
    <g className="jar-particles" fill="var(--art-petal-1,#e7d8ac)"><ellipse cx="58" cy="32" rx="3" ry="1.6" transform="rotate(-22 58 32)"/><ellipse cx="89" cy="29" rx="2.7" ry="1.5" transform="rotate(26 89 29)"/></g>
    <g clipPath={`url(#${glassClip})`}><path className="jar-light-sweep" d="M49 119 65 54h12l-16 65Z" fill="var(--art-petal-2,#fffdf6)"/></g>
    <path className="jar-reflection" d="M43 108V77q0-9 7-13m51 13v26" fill="none" stroke="#fffdf6" strokeWidth="2.5" strokeLinecap="round" opacity=".8"/>
    <g className="jar-lid"><path d="m51 36-3-10q0-5 6-5h37q6 0 7 5l-3 10Z" fill="var(--art-paper,#c9af82)" stroke="#aa9168"/><ellipse cx="73" cy="22" rx="25" ry="4" fill="var(--art-letter,#e2cda4)" stroke="#aa9168"/><rect x="48" y="36" width="50" height="6" rx="3" fill="var(--art-glass-light,#f0f0dc)" stroke="#8c9e87"/></g>
    <path d="m51 45 43 0" stroke="#9c8d68" strokeWidth="1.3"/>
    <path className="jar-glints" d="M24 56v10m-5-5h10m92 29v10m-5-5h10" stroke="var(--art-gold-line,#a7a078)" strokeWidth=".7"/>
  </svg>
}

export function GrowingPlant({ stage, variant = 1, animateGrowth = false }: { stage: number; variant?: number; animateGrowth?: boolean }) {
  return <svg viewBox="0 0 100 94" aria-hidden="true" className="growth-art" data-growth-motion={animateGrowth ? '' : undefined}>
    <ellipse cx="50" cy="80" rx="28" ry="7" fill="#b4a482" opacity=".34"/>
    {stage === 0 ? <g className="growth-seed"><ellipse cx="49" cy="71" rx="8" ry="5" transform="rotate(-25 49 71)" fill="#a88355"/></g> : <>
      <path className="growth-stem" pathLength="1" d={stage === 1 ? 'M50 77q-4-11 2-21' : 'M50 78q-5-27 3-54m-3 38q10-15 21-18'} fill="none" stroke="var(--art-stem,#637d55)" strokeWidth="2"/>
      <g className="growth-leaf"><Leaf x={50} y={64} angle={-51} size={stage === 1 ? .36 : .59} tone={variant % 4}/></g>
      <g className="growth-leaf"><Leaf x={51} y={58} angle={49} size={stage === 1 ? .34 : .54} tone={1}/></g>
      {stage > 1 && <g className="growth-leaf"><Leaf x={51} y={45} angle={-48} size={.44} tone={3}/></g>}
      {stage === 3 && <g className="growth-bloom">
        {variant === 4 ? <g fill="var(--garden-lavender, #9b84a9)" stroke="var(--art-stem, #637d55)" strokeWidth=".4">
          {[0,1,2,3].map(i=><g key={i}><ellipse cx={50-i*.5} cy={13+i*5} rx="3" ry="3.6" transform={'rotate(-28 50 '+(13+i*5)+')'}/><ellipse cx={55+i*.4} cy={15+i*5} rx="3" ry="3.5" transform={'rotate(26 55 '+(15+i*5)+')'}/></g>)}
        </g> : variant === 5 ? <g stroke="var(--art-petal-2, #f5e9cc)" strokeWidth="1.25" strokeLinecap="round">
          {Array.from({length:12},(_,i)=><path key={i} d="M53 24v-13m-2 2 2-2 2 2" transform={'rotate('+(i*30)+' 53 24)'}/>)}<circle cx="53" cy="24" r="3" fill="var(--art-petal-1, #e7d8ac)"/>
        </g> : <><Bloom x={53} y={24} scale={.74} variant={variant}/><Bloom x={71} y={44} scale={.4} variant={variant}/></>}
      </g>}
    </>}
  </svg>
}

export function WateringEffect() {
  return <svg className="watering-effect" viewBox="0 0 100 94" aria-hidden="true" fill="none">
    <g className="watering-can" stroke="var(--forest)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M43 20h22l-3 14H46Zm4 0q-5-8-10-2-4 6 9 9m18-4 11-6 3 3-15 10m-12-10v-4h9v4"/>
    </g>
    <g className="watering-drops" fill="#80aebb"><path d="M82 26q3 5 0 6-3-1 0-6Zm-7 7q3 5 0 6-3-1 0-6Zm8 5q3 5 0 6-3-1 0-6Z"/></g>
  </svg>
}

export function BotanicalCheckmark() {
  return <svg className="botanical-checkmark" viewBox="0 0 72 72" aria-hidden="true">
    <circle cx="36" cy="36" r="27" fill="var(--pale-sage)" stroke="var(--border)"/>
    <path className="botanical-check-stroke" pathLength="1" d="m23 37 9 9 18-22" fill="none" stroke="var(--forest)" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round"/>
    <Leaf x={51} y={49} angle={59} size={.42} tone={1}/>
  </svg>
}

export function Envelope({ open = false }: { open?: boolean }) {
  return <svg className={open ? 'envelope open' : 'envelope'} viewBox="0 0 230 174" aria-hidden="true">
    <ellipse cx="115" cy="148" rx="89" ry="8" fill="#ac9b7c" opacity=".17"/>
    <Branch x={64} y={143} angle={-52} scale={.66}/><Branch x={166} y={143} angle={49} scale={.69}/>
    <g transform="rotate(-8 114 100)"><path d="M48 73l66-38 66 38v64H48Z" fill="var(--art-paper,#d3b58b)" stroke="#a99169"/>
      <g className="envelope-sheet">
        <rect x="66" y="47" width="96" height="76" rx="3" fill="var(--art-petal-2,#fffaf0)" stroke="#c5b18b"/>
        <path d="M83 66h62m-58 9h53m-52 9h49" stroke="#c3b389" strokeWidth="1.2"/>
      </g>
      <path d="M48 73l66 39 66-39v64H48Z" fill="var(--art-letter,#ead7b6)" stroke="#b39a70"/>
      <path d="m48 137 48-35m84 35-48-35" stroke="#b39a70"/>
      <path className="envelope-flap" d="M48 73h132l-66 40Z" fill="var(--art-paper,#e3caa3)" stroke="#b39a70"/>
      <g className="envelope-seal"><circle cx="114" cy="107" r="8.5" fill="#b97f6c"/><path d="m110 107 3 3 5-6" fill="none" stroke="#f6e7d4" strokeWidth=".9"/></g>
    </g>
  </svg>
}

export function Portrait() {
  return <div className="teacher-portrait">
    <img
      src={teacherPortrait}
      alt="Phòng Tư vấn Tâm lý Học đường"
      className="teacher-portrait-img"
    />
  </div>
}

const cupFills = ['#d8e5ee', '#dce9d9', '#f3ead0', '#efe2cf', '#f0dcd9', '#e2ebd9']

export function WarmCup({ variant = 0 }: { variant?: number }) {
  const fill = cupFills[Math.abs(variant) % cupFills.length]
  return <svg className="warm-cup" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <ellipse cx="30" cy="54" rx="18" ry="4" fill="#ac9b7c" opacity=".22"/>
    <path d="M23 14q-2-4 1-7m10 8q-2-4 1-7" fill="none" stroke="var(--art-gold-line,#adbea5)" strokeWidth="1.4" strokeLinecap="round"/>
    <path d="M44 29c5 0 8 3 8 7.5S49 44 43 44" fill="none" stroke="#8a7c64" strokeWidth="1.8" strokeLinecap="round"/>
    <path d="M15 24h30l-2 19c-.8 6-5.5 10-13 10s-12.2-4-13-10Z" fill={fill} stroke="#8a7c64" strokeWidth="1.4" strokeLinejoin="round"/>
    <ellipse cx="30" cy="24" rx="15" ry="4" fill="#fffaf0" stroke="#8a7c64" strokeWidth="1.2"/>
    <ellipse cx="30" cy="24.4" rx="11.5" ry="2.5" fill="#d9be94" opacity=".65"/>
  </svg>
}
