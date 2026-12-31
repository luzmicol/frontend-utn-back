// Configuracion y logica pura de navegacion y pestanas de Explorar (movil y escritorio)

export const MOBILE_NAV_DESTINATIONS = [
  { key: 'home', to: '/', label: 'Inicio', end: true },
  { key: 'explore', to: '/explore', label: 'Explorar', end: false },
  { key: 'messages', to: '/messages', label: 'Mensajes', end: false },
  { key: 'profile', to: '/profile', label: 'Perfil', end: false }
]

// Orden visual de los 5 espacios de la barra inferior movil (el boton central es una accion, no una ruta)
export const MOBILE_BOTTOM_BAR_SLOTS = [
  { type: 'nav', key: 'home', to: '/', label: 'Inicio' },
  { type: 'nav', key: 'explore', to: '/explore', label: 'Explorar' },
  { type: 'action', key: 'create', label: 'Crear publicación' },
  { type: 'nav', key: 'messages', to: '/messages', label: 'Mensajes' },
  { type: 'nav', key: 'profile', to: '/profile', label: 'Perfil' }
]

// Acciones del header movil simplificado (sin boton Crear duplicado)
export const MOBILE_HEADER_ACTIONS = ['search', 'notifications', 'menu']

export const DESKTOP_NAV_DESTINATIONS = [
  { key: 'home', to: '/', label: 'Inicio', end: true },
  { key: 'explore', to: '/explore', label: 'Explorar', end: false },
  { key: 'communities', to: '/communities', label: 'Comunidades', end: false },
  { key: 'messages', to: '/messages', label: 'Mensajes', end: false },
  { key: 'notifications', to: '/notifications', label: 'Notificaciones', end: false },
  { key: 'profile', to: '/profile', label: 'Perfil', end: false },
  { key: 'settings', to: '/settings', label: 'Configuracion', end: false },
  { key: 'moderation', to: '/moderation', label: 'Moderación', end: false, staffOnly: true }
]

export const DESKTOP_EXPLORE_TABS = [
  { id: 'for_you', label: 'Para vos' },
  { id: 'trending', label: 'Tendencias' },
  { id: 'posts', label: 'Publicaciones' },
  { id: 'people', label: 'Personas' },
  { id: 'communities', label: 'Comunidades' }
]

export const MOBILE_EXPLORE_TABS = [
  { id: 'for_you', label: 'Para vos' },
  { id: 'trending', label: 'Tendencias' },
  { id: 'search', label: 'Buscar' }
]

export const EXPLORE_SEARCH_FILTERS = [
  { id: 'all', label: 'Todo' },
  { id: 'posts', label: 'Publicaciones' },
  { id: 'people', label: 'Personas' },
  { id: 'communities', label: 'Comunidades' }
]

export const VALID_DESKTOP_EXPLORE_TABS = new Set(DESKTOP_EXPLORE_TABS.map((t) => t.id))
export const VALID_MOBILE_EXPLORE_TABS = new Set(MOBILE_EXPLORE_TABS.map((t) => t.id))
export const VALID_SEARCH_FILTERS = new Set(EXPLORE_SEARCH_FILTERS.map((f) => f.id))
const SEARCH_SUBTABS = new Set(['posts', 'people', 'communities'])

/**
 * Resuelve que destino de la barra inferior movil corresponde a la ruta actual.
 * En movil, Comunidades vive dentro de Explorar, por lo que /communities* mantiene
 * coherencia visual bajo Explorar sin alterar rutas ni permisos.
 */
export function resolveMobileNavKey(pathname = '/') {
  const path = String(pathname || '/')
  if (path === '/') return 'home'
  if (path === '/explore' || path.startsWith('/explore/') || path === '/communities' || path.startsWith('/communities/')) {
    return 'explore'
  }
  if (path === '/messages' || path.startsWith('/messages/')) return 'messages'
  if (path === '/profile' || path.startsWith('/profile/')) return 'profile'
  return null
}

/**
 * Resuelve que destino de la barra lateral de escritorio corresponde a la ruta actual.
 */
export function resolveDesktopNavKey(pathname = '/', { isStaff = false } = {}) {
  const path = String(pathname || '/')
  if (path === '/') return 'home'
  if (path === '/explore' || path.startsWith('/explore/')) return 'explore'
  if (path === '/communities' || path.startsWith('/communities/')) return 'communities'
  if (path === '/messages' || path.startsWith('/messages/')) return 'messages'
  if (path === '/notifications' || path.startsWith('/notifications/')) return 'notifications'
  if (path === '/profile' || path.startsWith('/profile/')) return 'profile'
  if (path === '/settings' || path.startsWith('/settings/')) return 'settings'
  if (isStaff && (path === '/moderation' || path.startsWith('/moderation/'))) return 'moderation'
  return null
}

/**
 * Resuelve estado inicial de Explorar a partir del snapshot de navegacion (POP),
 * query params de URL y viewport actual (movil vs escritorio).
 */
export function resolveExploreInitialState({ snapshot = null, searchParams = null, isMobile = false } = {}) {
  const getParam = (key) => {
    if (!searchParams) return ''
    if (typeof searchParams.get === 'function') return searchParams.get(key) || ''
    return searchParams[key] || ''
  }

  const urlTab = String(getParam('tab') || '').trim()
  const urlFilter = String(getParam('filter') || '').trim()
  const urlQuery = String(getParam('q') || '').trim()

  const snapFilter = VALID_SEARCH_FILTERS.has(snapshot?.searchFilter) ? snapshot.searchFilter : null
  const validUrlFilter = VALID_SEARCH_FILTERS.has(urlFilter) ? urlFilter : null

  if (isMobile) {
    let activeTab = 'for_you'
    let searchFilter = snapFilter || validUrlFilter || 'all'

    if (snapshot?.activeTab) {
      if (VALID_MOBILE_EXPLORE_TABS.has(snapshot.activeTab)) {
        activeTab = snapshot.activeTab
      } else if (SEARCH_SUBTABS.has(snapshot.activeTab)) {
        activeTab = 'search'
        searchFilter = snapFilter || snapshot.activeTab
      }
    } else if (urlTab) {
      if (VALID_MOBILE_EXPLORE_TABS.has(urlTab)) {
        activeTab = urlTab
      } else if (SEARCH_SUBTABS.has(urlTab)) {
        activeTab = 'search'
        searchFilter = validUrlFilter || urlTab
      }
    } else if (urlQuery) {
      activeTab = 'search'
      searchFilter = validUrlFilter || 'all'
    }

    const searchQuery =
      snapshot?.searchQuery ??
      (activeTab === 'search' ? urlQuery : '')

    return {
      activeTab,
      searchFilter,
      searchQuery
    }
  }

  // Escritorio: conservar las 5 pestanas actuales
  let activeTab = 'for_you'
  if (snapshot?.activeTab && VALID_DESKTOP_EXPLORE_TABS.has(snapshot.activeTab)) {
    activeTab = snapshot.activeTab
  } else if (snapshot?.activeTab === 'search') {
    activeTab = SEARCH_SUBTABS.has(snapFilter) ? snapFilter : 'people'
  } else if (VALID_DESKTOP_EXPLORE_TABS.has(urlTab)) {
    activeTab = urlTab
  } else if (urlTab === 'search') {
    activeTab = SEARCH_SUBTABS.has(validUrlFilter) ? validUrlFilter : 'people'
  } else if (urlQuery) {
    activeTab = 'people'
  }

  const searchFilter = snapFilter || validUrlFilter || (SEARCH_SUBTABS.has(activeTab) ? activeTab : 'all')
  const searchQuery = snapshot?.searchQuery ?? urlQuery

  return {
    activeTab,
    searchFilter,
    searchQuery
  }
}

/**
 * Adapta la pestana activa al cambiar entre viewport movil y escritorio sin perder contexto.
 */
export function mapExploreTabForViewport({ activeTab, searchFilter = 'all', toMobile }) {
  if (toMobile) {
    if (SEARCH_SUBTABS.has(activeTab)) {
      return { activeTab: 'search', searchFilter: activeTab }
    }
    if (VALID_MOBILE_EXPLORE_TABS.has(activeTab)) {
      return { activeTab, searchFilter }
    }
    return { activeTab: 'for_you', searchFilter }
  }

  if (activeTab === 'search') {
    return {
      activeTab: SEARCH_SUBTABS.has(searchFilter) ? searchFilter : 'people',
      searchFilter
    }
  }
  if (VALID_DESKTOP_EXPLORE_TABS.has(activeTab)) {
    return { activeTab, searchFilter }
  }
  return { activeTab: 'for_you', searchFilter }
}

/**
 * Construye los query params deseados para Explorar preservando tab, filtro y query.
 */
export function buildExploreSearchParams({ activeTab, searchFilter = 'all', query = '', isMobile = false }) {
  const trimmedQuery = String(query || '').trim()
  const params = new URLSearchParams()

  if (isMobile) {
    if (activeTab === 'search') {
      params.set('tab', 'search')
      if (searchFilter && searchFilter !== 'all' && VALID_SEARCH_FILTERS.has(searchFilter)) {
        params.set('filter', searchFilter)
      }
      if (trimmedQuery) {
        params.set('q', trimmedQuery)
      }
    } else if (activeTab !== 'for_you') {
      params.set('tab', activeTab)
    }
    return params
  }

  if (activeTab !== 'for_you' || trimmedQuery) {
    params.set('tab', activeTab)
  }
  if (SEARCH_SUBTABS.has(activeTab) && trimmedQuery) {
    params.set('q', trimmedQuery)
  }
  return params
}
