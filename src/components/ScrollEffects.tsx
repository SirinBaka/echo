import { ArrowUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import { scrollBehavior } from '../app/motionPreference'

export function ScrollControls() {
  const [showTop, setShowTop] = useState(false)

  useEffect(() => {
    let wasPastFirstScreen = false
    function update() {
      const pastFirstScreen = window.scrollY >= Math.max(320, window.innerHeight * 0.65)
      if (pastFirstScreen !== wasPastFirstScreen) {
        wasPastFirstScreen = pastFirstScreen
        setShowTop(pastFirstScreen)
      }
    }

    window.addEventListener('scroll', update, {passive: true})
    window.addEventListener('resize', update)
    update()
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  function goToTop() {
    document.getElementById('main')?.focus({preventScroll: true})
    window.scrollTo({top: 0, behavior: scrollBehavior()})
  }

  return showTop && <button className="icon-button back-to-top" type="button" aria-label="Về đầu trang" data-tooltip="Về đầu trang" onClick={goToTop}>
    <ArrowUp size={20} strokeWidth={1.5} aria-hidden="true"/>
  </button>
}
