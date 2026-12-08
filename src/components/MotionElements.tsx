import type { CSSProperties, ReactNode } from 'react'

export function PageTransition({children, botanical = false}: {children: ReactNode; botanical?: boolean}) {
  return <div className={botanical ? 'page-transition page-transition--botanical' : 'page-transition'}>{children}</div>
}

export function ScrollReveal({children, className}: {children: ReactNode; className?: string}) {
  return <div className={className} data-scroll-reveal="type">{children}</div>
}

export function ParallaxLayer({children, className}: {children: ReactNode; className: string}) {
  return <div className={className} aria-hidden="true">{children}</div>
}

export function FloatingElement({children, depth}: {children: ReactNode; depth?: 'near' | 'far'}) {
  return <g className={'floating-leaf' + (depth ? ' floating-leaf-' + depth : '')}>{children}</g>
}

export function AnimatedSVG({children, className, viewBox, observe = false}: {children: ReactNode; className: string; viewBox: string; observe?: boolean}) {
  return <svg className={className} aria-hidden="true" viewBox={viewBox} data-scroll-draw={observe ? '' : undefined}>{children}</svg>
}

export function TextReveal({children}: {children: ReactNode}) {
  return <span className="reveal-line"><span>{children}</span></span>
}

export function StaggerContainer({children}: {children: ReactNode}) {
  return <div className="jar-grid">{children}</div>
}

export function StaggerItem({children, className}: {children: ReactNode; className: string}) {
  return <article className={className} data-scroll-reveal="jar">{children}</article>
}

export function RevealImage({children, className, variant}: {children: ReactNode; className?: string; variant: 'arch' | 'curtain'}) {
  return <figure className={className} data-scroll-reveal={variant}>{children}</figure>
}

export function AnimatedCounter({value}: {value: number}) {
  return <strong className="animated-counter" data-count={value} style={{'--final-count': value} as CSSProperties}>
    <span className="screen-reader-only">{value}</span>
  </strong>
}
