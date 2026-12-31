import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '../utils/navigationGestures'

const INITIAL_STYLE = {
  opacity: 0,
  ready: false,
  animate: false,
  x: 0,
  y: 0,
  width: 0,
  height: 0
}

/**
 * Hook compartido para el indicador deslizante Crystal UI.
 * Funciona tanto en eje horizontal (barra inferior movil, pestanas de Explorar)
 * como vertical (barra lateral de escritorio) sin provocar saltos de layout.
 */
export function useSlidingIndicator({
  containerRef,
  activeKey,
  itemCount = 0,
  insetX = 0,
  insetY = 0
}) {
  const itemRefs = useRef(new Map())
  const hasMeasuredRef = useRef(false)
  const [indicator, setIndicator] = useState(INITIAL_STYLE)

  const registerItem = useCallback((key) => {
    return (node) => {
      if (node) {
        itemRefs.current.set(key, node)
      } else {
        itemRefs.current.delete(key)
      }
    }
  }, [])

  const measure = useCallback(
    ({ allowAnimate = true } = {}) => {
      const container = containerRef?.current
      const activeNode = activeKey != null ? itemRefs.current.get(activeKey) : null

      if (!container || !activeNode) {
        setIndicator((prev) => (prev.opacity === 0 ? prev : { ...prev, opacity: 0 }))
        return
      }

      const rawWidth = activeNode.offsetWidth
      const rawHeight = activeNode.offsetHeight

      if (rawWidth <= 0 || rawHeight <= 0) {
        return
      }

      const x = activeNode.offsetLeft + insetX
      const y = activeNode.offsetTop + insetY
      const width = Math.max(0, rawWidth - insetX * 2)
      const height = Math.max(0, rawHeight - insetY * 2)

      const shouldAnimate =
        allowAnimate && hasMeasuredRef.current && !prefersReducedMotion()

      hasMeasuredRef.current = true

      setIndicator((prev) => {
        if (
          prev.opacity === 1 &&
          prev.ready &&
          Math.abs(prev.x - x) < 0.5 &&
          Math.abs(prev.y - y) < 0.5 &&
          Math.abs(prev.width - width) < 0.5 &&
          Math.abs(prev.height - height) < 0.5
        ) {
          return prev
        }
        return {
          opacity: 1,
          ready: true,
          animate: shouldAnimate,
          x,
          y,
          width,
          height
        }
      })
    },
    [containerRef, activeKey, insetX, insetY]
  )

  useLayoutEffect(() => {
    measure({ allowAnimate: true })
  }, [measure, itemCount])

  useEffect(() => {
    const container = containerRef?.current
    if (!container) return undefined

    let rafId = null
    const scheduleMeasure = () => {
      if (rafId !== null) cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        rafId = null
        measure({ allowAnimate: false })
      })
    }

    let observer = null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(scheduleMeasure)
      observer.observe(container)
    }

    window.addEventListener('resize', scheduleMeasure, { passive: true })
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(scheduleMeasure).catch(() => {})
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId)
      if (observer) observer.disconnect()
      window.removeEventListener('resize', scheduleMeasure)
    }
  }, [containerRef, measure, itemCount])

  const indicatorStyle = {
    opacity: indicator.opacity,
    width: `${indicator.width}px`,
    height: `${indicator.height}px`,
    transform: `translate3d(${indicator.x}px, ${indicator.y}px, 0)`,
    transition: indicator.animate ? undefined : 'none'
  }

  return {
    registerItem,
    indicatorStyle,
    isReady: indicator.ready && indicator.opacity === 1
  }
}
