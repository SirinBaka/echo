import { useEffect, useState, type RefObject } from 'react'

export function useInViewport(ref: RefObject<Element | null>) {
  const [inViewport, setInViewport] = useState(false)
  useEffect(() => {
    if (!ref.current || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(([entry]) => setInViewport(entry.isIntersecting))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [ref])
  return inViewport
}
