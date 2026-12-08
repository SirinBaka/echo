export const duration = {
  instant: .08, press: .10, fast: .15, normal: .22, medium: .30, slow: .40,
  reveal: .50, cinematic: .75, ambient: 12,
} as const

export const easing = {
  soft: [.22, 1, .36, 1],
  organic: [.22, 1, .36, 1],
  entrance: [.22, 1, .36, 1],
  exit: [.4, 0, 1, 1],
  spring: [.2, .8, .3, 1.02],
  natural: [.65, 0, .35, 1],
  standard: [.4, 0, .2, 1],
  decelerate: [0, 0, .2, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>

export const springs = {
  soft: {stiffness: 260, damping: 24, mass: .8},
  snappy: {stiffness: 400, damping: 30, mass: .7},
  gentle: {stiffness: 180, damping: 25, mass: 1},
} as const

export function installMotionTokens() {
  const style = document.documentElement.style
  for (const [name, seconds] of Object.entries(duration)) style.setProperty('--motion-' + name, seconds + 's')
  for (const [name, curve] of Object.entries(easing)) style.setProperty('--ease-' + name, 'cubic-bezier(' + curve.join(',') + ')')
  style.setProperty('--motion-micro', duration.fast + 's')
}
