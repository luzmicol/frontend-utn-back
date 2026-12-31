// Utilidades puras para gestos tactiles, swipe horizontal y preferencia reduced-motion

export const SWIPE_CONFIG = {
  minX: 56,
  maxY: 72,
  edgeMargin: 24,
  maxDurationMs: 600,
  directionRatio: 1.6
}

export const SCRUB_CONFIG = {
  activateMoveX: 10,
  cancelMoveY: 14,
  holdDelayMs: 140
}

export const SWIPE_BLOCKED_SELECTOR =
  'input, textarea, select, button, a, video, audio, [role="slider"], [data-no-swipe], .post-card__media, .video-player, .explore-search-filters'

/**
 * Devuelve true si el usuario prefiere movimiento reducido.
 */
export function prefersReducedMotion(win = typeof window !== 'undefined' ? window : null) {
  if (!win || typeof win.matchMedia !== 'function') return false
  try {
    return Boolean(win.matchMedia('(prefers-reduced-motion: reduce)').matches)
  } catch {
    return false
  }
}

/**
 * Evalua un gesto de swipe horizontal sobre el contenido de Explorar.
 * Retorna 'next' (deslizar hacia la izquierda), 'prev' (hacia la derecha) o null si debe ignorarse.
 */
export function evaluateHorizontalSwipe({
  startX,
  startY,
  endX,
  endY,
  elapsedMs,
  viewportWidth,
  isInteractiveTarget = false,
  hasHorizontalScrollParent = false
}) {
  if (isInteractiveTarget || hasHorizontalScrollParent) return null
  if (typeof elapsedMs !== 'number' || elapsedMs < 0 || elapsedMs > SWIPE_CONFIG.maxDurationMs) {
    return null
  }
  if (
    typeof viewportWidth === 'number' &&
    viewportWidth > 0 &&
    (startX < SWIPE_CONFIG.edgeMargin || startX > viewportWidth - SWIPE_CONFIG.edgeMargin)
  ) {
    return null
  }

  const dx = endX - startX
  const dy = endY - startY
  const absX = Math.abs(dx)
  const absY = Math.abs(dy)

  if (absX < SWIPE_CONFIG.minX) return null
  if (absY > SWIPE_CONFIG.maxY) return null
  if (absX <= absY * SWIPE_CONFIG.directionRatio) return null

  return dx < 0 ? 'next' : 'prev'
}

/**
 * Resuelve el siguiente tab ID en la direccion solicitada sin desbordar los limites.
 */
export function resolveNextTabId(tabs, currentTabId, direction) {
  if (!Array.isArray(tabs) || tabs.length === 0) return null
  const currentIndex = tabs.findIndex((tab) => tab.id === currentTabId)
  if (currentIndex === -1) return null
  if (direction === 'next' && currentIndex < tabs.length - 1) {
    return tabs[currentIndex + 1].id
  }
  if (direction === 'prev' && currentIndex > 0) {
    return tabs[currentIndex - 1].id
  }
  return null
}

/**
 * Verifica en el DOM si algun ancestro entre target y boundary tiene scroll horizontal activo.
 */
export function hasScrollableHorizontalAncestor(target, boundaryEl = null) {
  if (!target || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return false
  }
  let node = target.nodeType === 1 ? target : target.parentElement
  while (node && node !== boundaryEl && node !== document.body) {
    if (node.scrollWidth > node.clientWidth + 2) {
      const style = window.getComputedStyle(node)
      const overflowX = style?.overflowX || ''
      if (overflowX === 'auto' || overflowX === 'scroll') {
        return true
      }
    }
    node = node.parentElement
  }
  return false
}

/**
 * Evalua si el movimiento tactil en la barra inferior movil debe activar el modo scrub
 * o cancelarse para no interferir con scroll vertical.
 */
export function evaluateNavScrub({
  startX,
  startY,
  currentX,
  currentY,
  elapsedMs = 0,
  isScrubbing = false
}) {
  const absX = Math.abs(currentX - startX)
  const absY = Math.abs(currentY - startY)

  if (isScrubbing) {
    if (absY > 56) {
      return { active: false, cancelled: true }
    }
    return { active: true, cancelled: false }
  }

  if (absY > SCRUB_CONFIG.cancelMoveY && absY >= absX) {
    return { active: false, cancelled: true }
  }

  if (absX >= SCRUB_CONFIG.activateMoveX && absX > absY * 1.25) {
    return { active: true, cancelled: false }
  }

  if (elapsedMs >= SCRUB_CONFIG.holdDelayMs && absY <= SCRUB_CONFIG.cancelMoveY) {
    return { active: true, cancelled: false }
  }

  return { active: false, cancelled: false }
}

/**
 * Determina que indice de destino corresponde a una coordenada X dada sobre sus rectangulos.
 */
export function findDestinationIndexAtX(rects, clientX) {
  if (!Array.isArray(rects) || rects.length === 0 || typeof clientX !== 'number') {
    return -1
  }
  for (let i = 0; i < rects.length; i += 1) {
    const rect = rects[i]
    if (!rect) continue
    if (clientX >= rect.left && clientX <= rect.right) {
      return i
    }
  }
  if (clientX < rects[0].left) return 0
  if (clientX > rects[rects.length - 1].right) return rects.length - 1
  return -1
}
