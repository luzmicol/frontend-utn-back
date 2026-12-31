// Selector centralizado de controles interactivos dentro de PostCard que nunca deben abrir el visor
export const POST_CARD_INTERACTIVE_SELECTOR = [
  'a',
  'button',
  'input',
  'textarea',
  'select',
  '[role="button"]',
  '[role="menu"]',
  '[role="menuitem"]',
  '.post-card__interactions',
  '.post-card__action-pill',
  '.post-card__menu-wrap',
  '.post-card__confirm',
  '.post-card__edit-form',
  '.comment-section',
  '.video-player',
  'video'
].join(', ')

/**
 * Determina si un click sobre target dentro de PostCard puede abrir el visor de la publicacion.
 * Devuelve false si el evento se origino en Like u otro control interactivo interno.
 */
export function shouldOpenPostViewerFromTarget(target) {
  if (!target) return false
  const element = target.nodeType === 3 ? target.parentElement : target
  if (!element || typeof element.closest !== 'function') return true
  return !element.closest(POST_CARD_INTERACTIVE_SELECTOR)
}

/**
 * Detiene la propagacion hacia el contenedor clickeable de PostCard sin usar preventDefault
 * (preserva scroll vertical, foco y navegacion por teclado).
 */
export function stopCardEventPropagation(event) {
  event?.stopPropagation?.()
}
