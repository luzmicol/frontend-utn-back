import { onCacheClear } from './memoryCache.js'

const MAX_SCROLL_ENTRIES = 80
const MAX_SNAPSHOT_ENTRIES = 60
const MAX_HISTORY_KEYS = 200
const MAX_RESTORE_WATCH_MS = 1500

const scrollPositions = new Map()
const screenSnapshots = new Map()
let visitedKeys = []
let currentHistoryIndex = -1

function setLru(map, key, value, maxSize) {
  if (!key) return
  if (map.has(key)) {
    map.delete(key)
  } else if (map.size >= maxSize) {
    const oldestKey = map.keys().next().value
    if (oldestKey !== undefined) {
      map.delete(oldestKey)
    }
  }
  map.set(key, value)
}

function getLru(map, key) {
  if (!key || !map.has(key)) return null
  const value = map.get(key)
  map.delete(key)
  map.set(key, value)
  return value
}

export function clearNavigationContext() {
  scrollPositions.clear()
  screenSnapshots.clear()
  visitedKeys = []
  currentHistoryIndex = -1
}

// Garantizar aislamiento total entre cuentas cuando se limpia la cache de sesion
onCacheClear(clearNavigationContext)

export function recordNavigation(locationKey, navigationType = 'PUSH') {
  const key = locationKey || 'default'

  if (visitedKeys.length === 0) {
    visitedKeys = [key]
    currentHistoryIndex = 0
    return currentHistoryIndex
  }

  if (navigationType === 'REPLACE') {
    if (currentHistoryIndex >= 0 && currentHistoryIndex < visitedKeys.length) {
      visitedKeys[currentHistoryIndex] = key
    } else {
      visitedKeys = [key]
      currentHistoryIndex = 0
    }
    return currentHistoryIndex
  }

  if (navigationType === 'POP') {
    const existingIdx = visitedKeys.lastIndexOf(key)
    if (existingIdx !== -1) {
      currentHistoryIndex = existingIdx
    } else {
      // Entrada anterior a una recarga o fuera del stack registrado
      visitedKeys = [key]
      currentHistoryIndex = 0
    }
    return currentHistoryIndex
  }

  // PUSH: recortar rama forward si veniamos de un POP y apilar nueva entrada
  if (visitedKeys[currentHistoryIndex] === key) {
    return currentHistoryIndex
  }
  const nextStack = visitedKeys.slice(0, currentHistoryIndex + 1)
  nextStack.push(key)
  if (nextStack.length > MAX_HISTORY_KEYS) {
    nextStack.shift()
  }
  visitedKeys = nextStack
  currentHistoryIndex = visitedKeys.length - 1
  return currentHistoryIndex
}

export function canGoBackInApp() {
  return currentHistoryIndex > 0
}

export function goBackSafely(navigate, fallbackPath = '/') {
  if (canGoBackInApp()) {
    navigate(-1)
    return true
  }
  navigate(fallbackPath)
  return false
}

export function saveScrollPosition(locationKey, position) {
  if (!locationKey || !position) return
  const x = Math.max(0, Number(position.x) || 0)
  const y = Math.max(0, Number(position.y) || 0)
  setLru(
    scrollPositions,
    locationKey,
    {
      x,
      y,
      containerSelector: position.containerSelector || null,
      savedAt: Date.now()
    },
    MAX_SCROLL_ENTRIES
  )
}

export function getSavedScrollPosition(locationKey) {
  return getLru(scrollPositions, locationKey)
}

export function saveScreenSnapshot(locationKey, snapshot) {
  if (!locationKey || !snapshot || typeof snapshot !== 'object') return
  const prev = screenSnapshots.get(locationKey) || {}
  setLru(
    screenSnapshots,
    locationKey,
    { ...prev, ...snapshot },
    MAX_SNAPSHOT_ENTRIES
  )
}

export function getScreenSnapshot(locationKey) {
  return getLru(screenSnapshots, locationKey)
}

export function readCurrentScroll(containerSelector = null) {
  if (typeof window === 'undefined') return { x: 0, y: 0, containerSelector }
  if (containerSelector && typeof document !== 'undefined') {
    const el = document.querySelector(containerSelector)
    if (el) {
      return { x: el.scrollLeft || 0, y: el.scrollTop || 0, containerSelector }
    }
  }
  return {
    x: window.scrollX ?? window.pageXOffset ?? 0,
    y: window.scrollY ?? window.pageYOffset ?? 0,
    containerSelector: null
  }
}

export function applyScrollRestoration(saved, { maxWatchMs = MAX_RESTORE_WATCH_MS } = {}) {
  if (typeof window === 'undefined' || !saved) return () => {}

  const targetX = Math.max(0, Number(saved.x) || 0)
  const targetY = Math.max(0, Number(saved.y) || 0)
  const selector = saved.containerSelector || null

  let cancelled = false
  let rafId = null
  let timeoutId = null
  let observer = null

  const getContainer = () => {
    if (selector && typeof document !== 'undefined') {
      return document.querySelector(selector)
    }
    return null
  }

  const getScrollMetrics = () => {
    const el = getContainer()
    if (el) {
      return {
        currentY: el.scrollTop,
        maxY: Math.max(0, el.scrollHeight - el.clientHeight)
      }
    }
    const docEl = document.documentElement
    const body = document.body
    const scrollHeight = Math.max(docEl?.scrollHeight || 0, body?.scrollHeight || 0)
    const viewportHeight = window.innerHeight || docEl?.clientHeight || 0
    return {
      currentY: window.scrollY ?? window.pageYOffset ?? 0,
      maxY: Math.max(0, scrollHeight - viewportHeight)
    }
  }

  const scrollNow = () => {
    const el = getContainer()
    if (el) {
      el.scrollTo({ top: targetY, left: targetX, behavior: 'instant' })
    } else {
      window.scrollTo({ top: targetY, left: targetX, behavior: 'instant' })
    }
  }

  const cleanup = () => {
    if (cancelled) return
    cancelled = true
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
    if (timeoutId !== null) {
      clearTimeout(timeoutId)
      timeoutId = null
    }
    if (observer) {
      observer.disconnect()
      observer = null
    }
    window.removeEventListener('wheel', cleanup, { passive: true })
    window.removeEventListener('touchstart', cleanup, { passive: true })
    window.removeEventListener('pointerdown', cleanup, { passive: true })
    window.removeEventListener('keydown', handleKeyCancel)
  }

  const handleKeyCancel = (event) => {
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) {
      cleanup()
    }
  }

  const tryRestore = () => {
    if (cancelled) return
    scrollNow()
    const { currentY, maxY } = getScrollMetrics()
    // Si ya alcanzamos la posicion deseada (margen 2px), terminamos
    if (targetY === 0 || (maxY >= targetY - 2 && Math.abs(currentY - targetY) <= 2)) {
      cleanup()
    }
  }

  window.addEventListener('wheel', cleanup, { passive: true })
  window.addEventListener('touchstart', cleanup, { passive: true })
  window.addEventListener('pointerdown', cleanup, { passive: true })
  window.addEventListener('keydown', handleKeyCancel)

  rafId = requestAnimationFrame(() => {
    rafId = null
    tryRestore()
    if (cancelled) return

    // Observar crecimiento de altura mientras cargan cards/imagenes asincronas
    if (typeof ResizeObserver !== 'undefined') {
      const targetNode = getContainer() || document.body
      if (targetNode) {
        observer = new ResizeObserver(() => {
          if (cancelled) return
          if (rafId !== null) cancelAnimationFrame(rafId)
          rafId = requestAnimationFrame(() => {
            rafId = null
            tryRestore()
          })
        })
        observer.observe(targetNode)
      }
    }

    timeoutId = setTimeout(cleanup, maxWatchMs)
  })

  return cleanup
}
