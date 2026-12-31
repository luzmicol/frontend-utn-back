import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  DESKTOP_EXPLORE_TABS,
  DESKTOP_NAV_DESTINATIONS,
  EXPLORE_SEARCH_FILTERS,
  MOBILE_BOTTOM_BAR_SLOTS,
  MOBILE_EXPLORE_TABS,
  MOBILE_HEADER_ACTIONS,
  MOBILE_NAV_DESTINATIONS,
  buildExploreSearchParams,
  mapExploreTabForViewport,
  resolveDesktopNavKey,
  resolveExploreInitialState,
  resolveMobileNavKey
} from './navigationConfig.js'
import {
  evaluateHorizontalSwipe,
  evaluateNavScrub,
  findDestinationIndexAtX,
  prefersReducedMotion,
  resolveNextTabId
} from './navigationGestures.js'
import {
  clearNavigationContext,
  getSavedScrollPosition,
  getScreenSnapshot,
  recordNavigation,
  saveScreenSnapshot,
  saveScrollPosition
} from './navigationContext.js'

test('barra inferior movil: exactamente 4 destinos principales con etiquetas completas y sin Comunidades permanente', () => {
  assert.equal(MOBILE_NAV_DESTINATIONS.length, 4)
  assert.deepEqual(
    MOBILE_NAV_DESTINATIONS.map((d) => ({ key: d.key, to: d.to, label: d.label })),
    [
      { key: 'home', to: '/', label: 'Inicio' },
      { key: 'explore', to: '/explore', label: 'Explorar' },
      { key: 'messages', to: '/messages', label: 'Mensajes' },
      { key: 'profile', to: '/profile', label: 'Perfil' }
    ]
  )
})

test('barra lateral escritorio: conserva todos los destinos existentes sin eliminar accesos', () => {
  const keys = DESKTOP_NAV_DESTINATIONS.map((d) => d.key)
  assert.deepEqual(keys, [
    'home',
    'explore',
    'communities',
    'messages',
    'notifications',
    'profile',
    'settings',
    'moderation'
  ])
})

test('correspondencia rutas -> estado activo en movil y escritorio', () => {
  assert.equal(resolveMobileNavKey('/'), 'home')
  assert.equal(resolveMobileNavKey('/explore'), 'explore')
  assert.equal(resolveMobileNavKey('/communities'), 'explore')
  assert.equal(resolveMobileNavKey('/communities/abc123'), 'explore')
  assert.equal(resolveMobileNavKey('/messages'), 'messages')
  assert.equal(resolveMobileNavKey('/profile'), 'profile')
  assert.equal(resolveMobileNavKey('/settings'), null)
  assert.equal(resolveMobileNavKey('/notifications'), null)

  assert.equal(resolveDesktopNavKey('/'), 'home')
  assert.equal(resolveDesktopNavKey('/explore'), 'explore')
  assert.equal(resolveDesktopNavKey('/communities'), 'communities')
  assert.equal(resolveDesktopNavKey('/communities/abc123'), 'communities')
  assert.equal(resolveDesktopNavKey('/messages'), 'messages')
  assert.equal(resolveDesktopNavKey('/notifications'), 'notifications')
  assert.equal(resolveDesktopNavKey('/profile'), 'profile')
  assert.equal(resolveDesktopNavKey('/settings'), 'settings')
  assert.equal(resolveDesktopNavKey('/moderation', { isStaff: false }), null)
  assert.equal(resolveDesktopNavKey('/moderation', { isStaff: true }), 'moderation')
})

test('Explorar: 3 pestanas en movil, 5 pestanas en escritorio y 4 filtros dentro de Buscar', () => {
  assert.deepEqual(
    MOBILE_EXPLORE_TABS.map((t) => t.id),
    ['for_you', 'trending', 'search']
  )
  assert.deepEqual(
    DESKTOP_EXPLORE_TABS.map((t) => t.id),
    ['for_you', 'trending', 'posts', 'people', 'communities']
  )
  assert.deepEqual(
    EXPLORE_SEARCH_FILTERS.map((f) => f.id),
    ['all', 'posts', 'people', 'communities']
  )
})

test('acceso desde la lupa en movil: /explore?tab=search abre pestana Buscar con filtro Todo', () => {
  const params = new URLSearchParams('tab=search')
  const state = resolveExploreInitialState({ searchParams: params, isMobile: true })
  assert.equal(state.activeTab, 'search')
  assert.equal(state.searchFilter, 'all')
  assert.equal(state.searchQuery, '')
})

test('enlaces directos a sub-pestanas en movil se mapean a Buscar + filtro correspondiente', () => {
  const commState = resolveExploreInitialState({
    searchParams: new URLSearchParams('tab=communities&q=react'),
    isMobile: true
  })
  assert.equal(commState.activeTab, 'search')
  assert.equal(commState.searchFilter, 'communities')
  assert.equal(commState.searchQuery, 'react')

  const desktopFromMobileUrl = resolveExploreInitialState({
    searchParams: new URLSearchParams('tab=search&filter=posts&q=crystal'),
    isMobile: false
  })
  assert.equal(desktopFromMobileUrl.activeTab, 'posts')
  assert.equal(desktopFromMobileUrl.searchFilter, 'posts')
  assert.equal(desktopFromMobileUrl.searchQuery, 'crystal')
})

test('cambio de viewport movil <-> escritorio preserva pestana y filtro sin perder contexto', () => {
  assert.deepEqual(
    mapExploreTabForViewport({ activeTab: 'communities', searchFilter: 'all', toMobile: true }),
    { activeTab: 'search', searchFilter: 'communities' }
  )
  assert.deepEqual(
    mapExploreTabForViewport({ activeTab: 'search', searchFilter: 'posts', toMobile: false }),
    { activeTab: 'posts', searchFilter: 'posts' }
  )
  assert.deepEqual(
    mapExploreTabForViewport({ activeTab: 'search', searchFilter: 'all', toMobile: false }),
    { activeTab: 'people', searchFilter: 'all' }
  )
  assert.deepEqual(
    mapExploreTabForViewport({ activeTab: 'trending', searchFilter: 'all', toMobile: true }),
    { activeTab: 'trending', searchFilter: 'all' }
  )
})

test('buildExploreSearchParams refleja tab, filtros de Buscar y query correctamente', () => {
  const mobileAll = buildExploreSearchParams({
    activeTab: 'search',
    searchFilter: 'all',
    query: 'loop',
    isMobile: true
  })
  assert.equal(mobileAll.toString(), 'tab=search&q=loop')

  const mobileComms = buildExploreSearchParams({
    activeTab: 'search',
    searchFilter: 'communities',
    query: 'utn',
    isMobile: true
  })
  assert.equal(mobileComms.toString(), 'tab=search&filter=communities&q=utn')

  const desktopPosts = buildExploreSearchParams({
    activeTab: 'posts',
    query: 'diseño',
    isMobile: false
  })
  assert.equal(desktopPosts.get('tab'), 'posts')
  assert.equal(desktopPosts.get('q'), 'diseño')
})

test('preservacion de contexto de busqueda, filtro y scroll al volver atras (POP)', () => {
  clearNavigationContext()
  recordNavigation('k-explore-search', 'POP')
  saveScreenSnapshot('k-explore-search', {
    activeTab: 'search',
    searchFilter: 'communities',
    searchQuery: 'devs'
  })
  saveScrollPosition('k-explore-search', { x: 0, y: 420 })

  // Navegar a una comunidad y regresar con POP
  recordNavigation('k-community-1', 'PUSH')
  recordNavigation('k-explore-search', 'POP')

  const snapshot = getScreenSnapshot('k-explore-search')
  const restored = resolveExploreInitialState({ snapshot, isMobile: true })
  assert.equal(restored.activeTab, 'search')
  assert.equal(restored.searchFilter, 'communities')
  assert.equal(restored.searchQuery, 'devs')
  assert.equal(getSavedScrollPosition('k-explore-search').y, 420)
})

test('prefersReducedMotion respeta la media query del entorno', () => {
  assert.equal(
    prefersReducedMotion({ matchMedia: () => ({ matches: true }) }),
    true
  )
  assert.equal(
    prefersReducedMotion({ matchMedia: () => ({ matches: false }) }),
    false
  )
  assert.equal(prefersReducedMotion(null), false)
})

test('swipe horizontal en Explorar: cambia pestanas solo ante gesto horizontal valido y no interfiere con scroll vertical', () => {
  // Deslizamiento horizontal claro hacia la izquierda -> siguiente pestana
  const dirNext = evaluateHorizontalSwipe({
    startX: 280,
    startY: 300,
    endX: 160,
    endY: 312,
    elapsedMs: 200,
    viewportWidth: 390
  })
  assert.equal(dirNext, 'next')
  assert.equal(resolveNextTabId(MOBILE_EXPLORE_TABS, 'for_you', dirNext), 'trending')
  assert.equal(resolveNextTabId(MOBILE_EXPLORE_TABS, 'trending', dirNext), 'search')
  assert.equal(resolveNextTabId(MOBILE_EXPLORE_TABS, 'search', dirNext), null)

  // Deslizamiento horizontal hacia la derecha -> pestana anterior
  const dirPrev = evaluateHorizontalSwipe({
    startX: 100,
    startY: 300,
    endX: 220,
    endY: 305,
    elapsedMs: 180,
    viewportWidth: 390
  })
  assert.equal(dirPrev, 'prev')
  assert.equal(resolveNextTabId(MOBILE_EXPLORE_TABS, 'search', dirPrev), 'trending')

  // Scroll predominantemente vertical -> ignorado
  assert.equal(
    evaluateHorizontalSwipe({
      startX: 200,
      startY: 400,
      endX: 140,
      endY: 220,
      elapsedMs: 220,
      viewportWidth: 390
    }),
    null
  )

  // Inicio cerca del borde (gesto de sistema) -> ignorado
  assert.equal(
    evaluateHorizontalSwipe({
      startX: 10,
      startY: 300,
      endX: 180,
      endY: 300,
      elapsedMs: 180,
      viewportWidth: 390
    }),
    null
  )

  // Sobre control interactivo o contenedor con scroll horizontal -> ignorado
  assert.equal(
    evaluateHorizontalSwipe({
      startX: 260,
      startY: 300,
      endX: 120,
      endY: 300,
      elapsedMs: 180,
      viewportWidth: 390,
      isInteractiveTarget: true
    }),
    null
  )
  assert.equal(
    evaluateHorizontalSwipe({
      startX: 260,
      startY: 300,
      endX: 120,
      endY: 300,
      elapsedMs: 180,
      viewportWidth: 390,
      hasHorizontalScrollParent: true
    }),
    null
  )
})

test('scrub tactil en barra inferior movil: cancela ante scroll vertical y selecciona destino correcto por X', () => {
  assert.deepEqual(
    evaluateNavScrub({
      startX: 100,
      startY: 700,
      currentX: 104,
      currentY: 675,
      elapsedMs: 50,
      isScrubbing: false
    }),
    { active: false, cancelled: true }
  )

  assert.deepEqual(
    evaluateNavScrub({
      startX: 100,
      startY: 700,
      currentX: 135,
      currentY: 703,
      elapsedMs: 60,
      isScrubbing: false
    }),
    { active: true, cancelled: false }
  )

  const rects = [
    { left: 10, right: 95 },
    { left: 95, right: 180 },
    { left: 180, right: 265 },
    { left: 265, right: 350 }
  ]
  assert.equal(findDestinationIndexAtX(rects, 50), 0)
  assert.equal(findDestinationIndexAtX(rects, 140), 1)
  assert.equal(findDestinationIndexAtX(rects, 220), 2)
  assert.equal(findDestinationIndexAtX(rects, 310), 3)
  assert.equal(findDestinationIndexAtX(rects, 0), 0)
  assert.equal(findDestinationIndexAtX(rects, 400), 3)
})

test('barra inferior movil: 5 espacios con boton central Crear (+) como accion y 4 destinos de navegacion', () => {
  assert.equal(MOBILE_BOTTOM_BAR_SLOTS.length, 5)
  assert.deepEqual(
    MOBILE_BOTTOM_BAR_SLOTS.map((s) => ({ type: s.type, key: s.key })),
    [
      { type: 'nav', key: 'home' },
      { type: 'nav', key: 'explore' },
      { type: 'action', key: 'create' },
      { type: 'nav', key: 'messages' },
      { type: 'nav', key: 'profile' }
    ]
  )
  // El header movil ya no incluye el boton Crear duplicado
  assert.deepEqual(MOBILE_HEADER_ACTIONS, ['search', 'notifications', 'menu'])
  assert.equal(MOBILE_HEADER_ACTIONS.includes('create'), false)
  // El indicador deslizante nunca selecciona "create" como destino activo
  assert.notEqual(resolveMobileNavKey('/'), 'create')
  assert.notEqual(resolveMobileNavKey('/explore'), 'create')
  assert.notEqual(resolveMobileNavKey('/messages'), 'create')
  assert.notEqual(resolveMobileNavKey('/profile'), 'create')
})

test('reubicacion de Crear en movil: presente en barra inferior, ausente en header movil, intacto en escritorio y reutiliza PostComposer', () => {
  const srcRoot = resolve(import.meta.dirname, '..')
  const appLayoutJsx = readFileSync(resolve(srcRoot, 'Components/Layout/AppLayout.jsx'), 'utf8')
  const sidebarJsx = readFileSync(resolve(srcRoot, 'Components/Layout/Sidebar.jsx'), 'utf8')
  const createModalJsx = readFileSync(resolve(srcRoot, 'Components/Layout/CreatePostModal.jsx'), 'utf8')

  // Ausencia de boton duplicado en header movil
  assert.equal(appLayoutJsx.includes("className='mobile-header__create'"), false)
  // Presencia del boton central en barra inferior con icono Plus y nombre accesible
  assert.equal(appLayoutJsx.includes("className='mobile-nav__create'"), true)
  assert.equal(appLayoutJsx.includes("aria-label='Crear publicación'"), true)
  assert.equal(appLayoutJsx.includes('<Plus '), true)
  // El boton central no se registra en el indicador deslizante
  assert.equal(appLayoutJsx.includes("registerMobileNavItem('create')"), false)
  // Conservacion del boton actual en escritorio
  assert.equal(sidebarJsx.includes("className='sidebar__cta'"), true)
  assert.equal(sidebarJsx.includes('Crear publicacion'), true)
  // Reutilizacion del compositor existente en el modal sin navegacion
  assert.equal(createModalJsx.includes("import PostComposer from '../Post/PostComposer'"), true)
  assert.equal(createModalJsx.includes('<PostComposer'), true)
  assert.equal(createModalJsx.includes('useNavigate'), false)
})

test('boton central Crear usa tokens dinamicos por acento en los 6 temas y respeta reduced-motion', () => {
  const srcRoot = resolve(import.meta.dirname, '..')
  const appLayoutCss = readFileSync(resolve(srcRoot, 'Components/Layout/AppLayout.css'), 'utf8')
  const createModalCss = readFileSync(resolve(srcRoot, 'Components/Layout/CreatePostModal.css'), 'utf8')
  const themesCss = readFileSync(resolve(srcRoot, 'styles/themes.css'), 'utf8')

  const createBlockMatch = appLayoutCss.match(/\.mobile-nav__create\s*\{[\s\S]*?\}/)
  assert.ok(createBlockMatch, 'Debe existir la regla .mobile-nav__create en AppLayout.css')
  const createBlock = createBlockMatch[0]
  assert.equal(createBlock.includes('var(--crystal-cta-bg'), true)
  assert.equal(createBlock.includes('var(--on-primary'), true)
  // Sin hardcodear violeta en el boton
  assert.equal(createBlock.includes('#8b5cf6'), false)
  assert.equal(createBlock.includes('#7c3aed'), false)

  // Verificar que los 6 acentos definen --crystal-cta-bg y --on-primary en modo oscuro y claro
  for (const accent of ['violet', 'amber', 'ice', 'ruby', 'emerald', 'silver']) {
    assert.equal(themesCss.includes(`[data-theme='dark'][data-accent='${accent}']`), true)
    assert.equal(themesCss.includes(`[data-theme='light'][data-accent='${accent}']`), true)
  }

  // Compatibilidad con prefers-reduced-motion
  assert.equal(appLayoutCss.includes('.mobile-nav__create:active'), true)
  assert.equal(createModalCss.includes('@media (prefers-reduced-motion: reduce)'), true)
})
