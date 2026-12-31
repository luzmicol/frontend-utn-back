import { useEffect, useState } from 'react'
import { ArrowUp } from 'lucide-react'
import './ScrollToTopButton.css'

const SHOW_THRESHOLD_PX = 420

export default function ScrollToTopButton({ disabled = false }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (disabled || typeof window === 'undefined') {
      Promise.resolve().then(() => setVisible(false))
      return undefined
    }

    let rafId = null

    function evaluate() {
      rafId = null
      const y = window.scrollY ?? window.pageYOffset ?? 0
      setVisible(y > SHOW_THRESHOLD_PX)
    }

    function handleScroll() {
      if (rafId !== null) return
      rafId = requestAnimationFrame(evaluate)
    }

    evaluate()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', handleScroll)
      if (rafId !== null) cancelAnimationFrame(rafId)
    }
  }, [disabled])

  function handleClick() {
    if (typeof window === 'undefined') return
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: prefersReduced ? 'auto' : 'smooth'
    })
  }

  if (disabled) return null

  return (
    <button
      type='button'
      className={`scroll-top-btn${visible ? ' scroll-top-btn--visible' : ''}`}
      onClick={handleClick}
      aria-label='Volver arriba'
      title='Volver arriba'
      tabIndex={visible ? 0 : -1}
      aria-hidden={!visible}
    >
      <ArrowUp size={18} strokeWidth={2.2} />
    </button>
  )
}
