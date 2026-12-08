import { animate } from 'motion/mini'
import { useEffect, useState } from 'react'
import { useMotionPreference } from '../motion/preference'
import { duration, easing } from '../motion/tokens'

export function useScrollReveals(pathname: string) {
  const {level} = useMotionPreference()
  useEffect(() => {
    if (level === 'reduce' || !('IntersectionObserver' in window) || /^(\/teacher|\/admin)(\/|$)/.test(pathname)) return
    const targets = document.querySelectorAll('#main [data-scroll-reveal], #main [data-scroll-draw]')
    if (!targets.length) return
    const compact = matchMedia('(max-width: 760px)').matches
    const running = new Map<Element, ReturnType<typeof animate>>()

    function cancelAnimations() {
      running.forEach(animation => animation.cancel())
      running.clear()
    }

    const observer = new IntersectionObserver(entries => {
      let jarIndex = 0
      for (const {target, isIntersecting, intersectionRatio} of entries) {
        if (!isIntersecting || intersectionRatio < .12) continue
        observer.unobserve(target)
        if (target.hasAttribute('data-scroll-entered')) continue
        target.setAttribute('data-scroll-entered', '')
        const kind = target.getAttribute('data-scroll-reveal')
        if (kind === null || kind === 'arch' || kind === 'curtain') continue
        if (compact) {
          target.setAttribute('data-motion-compact-reveal', '')
          continue
        }

        const delay = kind === 'jar' ? Math.min(jarIndex++, 4) * .04 : 0
        const start = level === 'gentle' ? 'none' : 'translateY(8px)'
        const animation = animate(target, {
          opacity: [kind === 'type' ? .9 : .76, 1],
          transform: [start, 'none'],
        }, { duration: level === 'gentle' ? duration.fast : duration.reveal, delay, ease: easing.entrance })
        running.set(target, animation)
        const forget = () => {
          if (running.get(target) === animation) running.delete(target)
        }
        void animation.finished.then(forget, forget)
      }
    }, { threshold: .12 })
    targets.forEach(target => observer.observe(target))
    return () => {
      observer.disconnect()
      cancelAnimations()
    }
  }, [pathname, level])
}

export function useActiveChapter(pathname: string, enabled = true) {
  const [chapter, setChapter] = useState<string>()
  useEffect(() => {
    setChapter(undefined)
    if (!enabled || pathname !== '/' || !('IntersectionObserver' in window)) return
    const chapters = [...document.querySelectorAll<HTMLElement>('[data-story-chapter]')].reverse()
    let observer: IntersectionObserver
    function observe() {
      observer?.disconnect()
      const height = window.innerHeight
      const readingLine = Math.round(Math.min(height * .42, 245))
      const visible = new Set<Element>()
      observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target)
          else visible.delete(entry.target)
        }
        const active = chapters.find(section => visible.has(section))
        if (active) setChapter(active.dataset.storyChapter)
      }, { rootMargin: '-' + readingLine + 'px 0px -' + Math.max(0, height - readingLine - 2) + 'px 0px' })
      chapters.forEach(section => observer.observe(section))
    }
    observe()
    window.addEventListener('resize', observe)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', observe)
    }
  }, [pathname, enabled])
  return chapter
}
