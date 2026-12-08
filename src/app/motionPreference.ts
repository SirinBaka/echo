import { reducedMotionQuery } from '../motion/preference'

export function prefersReducedMotion() {
  return document.documentElement.dataset.motion === 'reduce' || window.matchMedia(reducedMotionQuery).matches
}

export function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? 'instant' : 'smooth'
}
