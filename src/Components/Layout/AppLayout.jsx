import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, LogOut, Menu, Plus, Search, Settings, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useNotifications } from '../../context/NotificationContext'
import { useUnreadMessages } from '../../context/UnreadMessagesContext'
import { PostViewerProvider } from '../../context/PostViewerContext'
import { ToastProvider } from '../../context/ToastContext'
import { searchUsers } from '../../services/userService'
import Avatar from '../UI/Avatar'
import ScrollToTopButton from '../UI/ScrollToTopButton'
import PostViewerModal from '../Post/PostViewerModal'
import Sidebar from './Sidebar'
import AmbientCrystalBackdrop from './AmbientCrystalBackdrop'
import { MOBILE_NAV_ITEMS } from './navItems'
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator'
import { resolveMobileNavKey } from '../../utils/navigationConfig'
import {
  evaluateNavScrub,
  findDestinationIndexAtX,
  SCRUB_CONFIG
} from '../../utils/navigationGestures'
import LogoutConfirmModal from './LogoutConfirmModal'
import CreatePostModal from './CreatePostModal'
import LegalAcceptanceGate from '../Legal/LegalAcceptanceGate'
import AppFooter from './AppFooter'
import NavigationScrollManager from './NavigationScrollManager'
import { invalidateCache, SHARED_CACHE_KEYS } from '../../utils/memoryCache'
import './AppLayout.css'

function RouteFallback() {
  return (
    <div className='loop-empty'>
      <p className='loop-empty__text'>Cargando...</p>
    </div>
  )
}

export default function AppLayout() {
  const { user, logout } = useAuth()
  const { unreadCount } = useNotifications()
  const { unreadMessagesCount } = useUnreadMessages()
  const navigate = useNavigate()
  const location = useLocation()
  const [showLogoutModal, setShowLogoutModal] = useState(false)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [topSearchQuery, setTopSearchQuery] = useState('')
  const [topSearchResults, setTopSearchResults] = useState([])
  const [topSearchOpen, setTopSearchOpen] = useState(false)
  const topSearchRef = useRef(null)

  useEffect(() => {
    const trimmed = topSearchQuery.trim()
    if (!trimmed) {
      return
    }
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const res = await searchUsers(trimmed, 6)
        if (!cancelled) {
          setTopSearchResults(res.data?.users ?? [])
        }
      } catch {
        if (!cancelled) setTopSearchResults([])
      }
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [topSearchQuery])

  useEffect(() => {
    if (!topSearchOpen) return
    function handleOutsideClick(event) {
      if (topSearchRef.current && !topSearchRef.current.contains(event.target)) {
        setTopSearchOpen(false)
      }
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape') setTopSearchOpen(false)
    }
    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [topSearchOpen])

  function handleTopSearchSubmit(event) {
    event.preventDefault()
    const trimmed = topSearchQuery.trim()
    setTopSearchOpen(false)
    if (trimmed) {
      navigate(`/explore?q=${encodeURIComponent(trimmed)}`)
    } else {
      navigate('/explore')
    }
  }

  useEffect(() => {
    if (!mobileMenuOpen) return
    function handleKeyDown(event) {
      if (event.key === 'Escape') setMobileMenuOpen(false)
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [mobileMenuOpen])

  const isMessagesRoute = location.pathname.startsWith('/messages')
  const isModerationRoute = location.pathname.startsWith('/moderation')
  const isFeedRoute = location.pathname === '/'
  const isExploreRoute = location.pathname.startsWith('/explore')
  const activeMobileKey = resolveMobileNavKey(location.pathname)
  const [scrubMobileKey, setScrubMobileKey] = useState(null)
  const scrubStateRef = useRef({
    active: false,
    cancelled: false,
    startX: 0,
    startY: 0,
    startTime: 0,
    holdTimer: null,
    suppressClickUntil: 0,
    rects: [],
    targetKey: null
  })
  const mobileNavRef = useRef(null)
  const visualMobileKey = scrubMobileKey || activeMobileKey
  const {
    registerItem: registerMobileNavItem,
    indicatorStyle: mobileNavIndicatorStyle,
    isReady: isMobileNavIndicatorReady
  } = useSlidingIndicator({
    containerRef: mobileNavRef,
    activeKey: visualMobileKey,
    itemCount: MOBILE_NAV_ITEMS.length,
    insetX: 3,
    insetY: 5
  })
  const badgeText = unreadCount > 99 ? '99+' : String(unreadCount)
  const messagesBadgeText =
    unreadMessagesCount > 99 ? '99+' : String(unreadMessagesCount)

  useEffect(() => {
    const scrubRef = scrubStateRef
    return () => {
      if (scrubRef.current.holdTimer) {
        clearTimeout(scrubRef.current.holdTimer)
      }
    }
  }, [])

  function handleMobileSearchClick() {
    setMobileMenuOpen(false)
    navigate('/explore?tab=search', {
      state: { focusSearch: Date.now() }
    })
  }

  function handleMobileNavTouchStart(event) {
    if (event.touches.length !== 1) return
    if (event.target?.closest?.('.mobile-nav__create')) return
    const navEl = mobileNavRef.current
    if (!navEl) return

    const touch = event.touches[0]
    const linkEls = Array.from(navEl.querySelectorAll('.mobile-nav__link'))
    const rects = linkEls.map((el) => {
      const r = el.getBoundingClientRect()
      return { left: r.left, right: r.right }
    })

    if (scrubStateRef.current.holdTimer) {
      clearTimeout(scrubStateRef.current.holdTimer)
    }

    scrubStateRef.current = {
      active: false,
      cancelled: false,
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: Date.now(),
      holdTimer: setTimeout(() => {
        const st = scrubStateRef.current
        if (st.cancelled || st.active) return
        st.active = true
        const idx = findDestinationIndexAtX(st.rects, st.startX)
        const item = MOBILE_NAV_ITEMS[idx]
        if (item) {
          st.targetKey = item.key
          setScrubMobileKey(item.key)
        }
      }, SCRUB_CONFIG.holdDelayMs),
      suppressClickUntil: scrubStateRef.current.suppressClickUntil,
      rects,
      targetKey: null
    }
  }

  function handleMobileNavTouchMove(event) {
    const st = scrubStateRef.current
    if (st.cancelled || event.touches.length !== 1) return
    const touch = event.touches[0]
    const decision = evaluateNavScrub({
      startX: st.startX,
      startY: st.startY,
      currentX: touch.clientX,
      currentY: touch.clientY,
      elapsedMs: Date.now() - st.startTime,
      isScrubbing: st.active
    })

    if (decision.cancelled) {
      st.cancelled = true
      st.active = false
      st.targetKey = null
      if (st.holdTimer) {
        clearTimeout(st.holdTimer)
        st.holdTimer = null
      }
      setScrubMobileKey(null)
      return
    }

    if (decision.active) {
      if (st.holdTimer) {
        clearTimeout(st.holdTimer)
        st.holdTimer = null
      }
      st.active = true
      const idx = findDestinationIndexAtX(st.rects, touch.clientX)
      const item = MOBILE_NAV_ITEMS[idx]
      if (item && item.key !== st.targetKey) {
        st.targetKey = item.key
        setScrubMobileKey(item.key)
      }
    }
  }

  function handleMobileNavTouchEnd() {
    const st = scrubStateRef.current
    if (st.holdTimer) {
      clearTimeout(st.holdTimer)
      st.holdTimer = null
    }

    const wasScrubbing = st.active
    const targetKey = st.targetKey
    st.active = false
    st.cancelled = false
    st.targetKey = null
    setScrubMobileKey(null)

    if (!wasScrubbing || !targetKey) return

    st.suppressClickUntil = Date.now() + 320
    const targetItem = MOBILE_NAV_ITEMS.find((item) => item.key === targetKey)
    if (!targetItem) return

    if (targetItem.to === '/' && location.pathname === '/') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      window.dispatchEvent(new CustomEvent('loop:feed-refresh'))
    } else if (targetKey !== activeMobileKey || location.pathname !== targetItem.to) {
      navigate(targetItem.to)
    }
  }

  function handleMobileNavTouchCancel() {
    const st = scrubStateRef.current
    if (st.holdTimer) {
      clearTimeout(st.holdTimer)
      st.holdTimer = null
    }
    st.active = false
    st.cancelled = false
    st.targetKey = null
    setScrubMobileKey(null)
  }

  function handleBrandClick(event) {
    if (location.pathname === '/') {
      event.preventDefault()
      window.location.reload()
    }
  }

  function handleOpenCreateModal() {
    setMobileMenuOpen(false)
    setShowCreateModal(true)
  }

  function handleModalPostCreated(newPost) {
    invalidateCache(SHARED_CACHE_KEYS.FEED_POSTS)
    if (user?._id) {
      invalidateCache(`profile:posts:${user._id}:`)
    }
    window.dispatchEvent(new CustomEvent('loop:post-created', { detail: newPost }))
  }

  function handleConfirmLogout() {
    setShowLogoutModal(false)
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <ToastProvider>
    <PostViewerProvider>
    <NavigationScrollManager />
    <div className='app-layout'>
      <AmbientCrystalBackdrop />
      <Sidebar
        onLogoutRequest={() => setShowLogoutModal(true)}
        onBrandClick={handleBrandClick}
      />

      <header className='desktop-topbar' aria-label='Barra superior'>
        <div className='desktop-topbar__inner'>
          <div className='desktop-topbar__search-wrap' ref={topSearchRef}>
            <form className='desktop-topbar__search' onSubmit={handleTopSearchSubmit} role='search'>
              <Search size={16} className='desktop-topbar__search-icon' aria-hidden='true' />
              <input
                id='desktop-global-search'
                name='global_search'
                type='search'
                className='desktop-topbar__search-input'
                placeholder='Buscar en LOOP...'
                value={topSearchQuery}
                onFocus={() => setTopSearchOpen(true)}
                onChange={(e) => {
                  const val = e.target.value
                  setTopSearchQuery(val)
                  setTopSearchOpen(true)
                  if (!val.trim()) setTopSearchResults([])
                }}
                aria-label='Buscar en LOOP'
              />
              {topSearchQuery && (
                <button
                  type='button'
                  className='desktop-topbar__search-clear'
                  onClick={() => {
                    setTopSearchQuery('')
                    setTopSearchResults([])
                  }}
                  aria-label='Limpiar búsqueda'
                >
                  <X size={14} />
                </button>
              )}
            </form>

            {topSearchOpen && topSearchQuery.trim() && (
              <div className='desktop-topbar__results' role='listbox' aria-label='Resultados de búsqueda'>
                {topSearchResults.length === 0 ? (
                  <p className='desktop-topbar__results-empty'>
                    Sin usuarios encontrados. Presioná Enter para buscar en Explorar.
                  </p>
                ) : (
                  topSearchResults.map((person) => {
                    const targetPath = person._id === user?._id ? '/profile' : `/users/${person._id}`
                    return (
                      <Link
                        key={person._id}
                        to={targetPath}
                        className='desktop-topbar__result-item'
                        onClick={() => {
                          setTopSearchOpen(false)
                          setTopSearchQuery('')
                          setTopSearchResults([])
                        }}
                      >
                        <Avatar name={person.nombre} avatarUrl={person.avatar_url} size='sm' />
                        <div className='desktop-topbar__result-meta'>
                          <span className='desktop-topbar__result-name'>{person.nombre}</span>
                          {person.username && (
                            <span className='desktop-topbar__result-handle'>@{person.username}</span>
                          )}
                        </div>
                      </Link>
                    )
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <header className='mobile-header'>
        <Link
          to='/'
          className='mobile-header__brand'
          aria-label='Ir al inicio de LOOP'
          onClick={handleBrandClick}
        >
          <img
            src='/loop-primary-logo.png'
            alt='LOOP'
            className='mobile-header__brand-img'
          />
        </Link>

        <div className='mobile-header__actions'>
          <button
            type='button'
            className={`mobile-header__search${isExploreRoute ? ' mobile-header__search--active' : ''}`}
            onClick={handleMobileSearchClick}
            aria-label='Buscar en LOOP'
          >
            <Search size={18} strokeWidth={2} />
          </button>

          <NavLink
            to='/notifications'
            className='mobile-header__notif'
            aria-label='Notificaciones'
          >
            <Bell size={18} strokeWidth={2} />
            {unreadCount > 0 && (
              <span className='mobile-header__badge'>{badgeText}</span>
            )}
          </NavLink>

          <button
            type='button'
            className={`mobile-header__menu${mobileMenuOpen ? ' mobile-header__menu--open' : ''}`}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={mobileMenuOpen}
            aria-controls='mobile-options-menu'
          >
            {mobileMenuOpen ? <X size={19} strokeWidth={2} /> : <Menu size={19} strokeWidth={2} />}
          </button>
        </div>
      </header>

      {mobileMenuOpen && (
        <>
          <div
            className='mobile-menu-backdrop'
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden='true'
          />
          <div
            id='mobile-options-menu'
            className='mobile-menu-dropdown'
            role='menu'
            aria-label='Opciones de cuenta'
          >
            <NavLink
              to='/settings'
              role='menuitem'
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `mobile-menu-dropdown__item${isActive ? ' mobile-menu-dropdown__item--active' : ''}`
              }
            >
              <Settings size={18} strokeWidth={2} />
              <span>Configuración</span>
            </NavLink>
            <button
              type='button'
              role='menuitem'
              className='mobile-menu-dropdown__item mobile-menu-dropdown__item--danger'
              onClick={() => {
                setMobileMenuOpen(false)
                setShowLogoutModal(true)
              }}
            >
              <LogOut size={18} strokeWidth={2} />
              <span>Cerrar sesión</span>
            </button>
          </div>
        </>
      )}

      <main className={`app-layout__main${isMessagesRoute ? ' app-layout__main--messages' : ''}`}>
        <div
          className={`app-layout__container${
            isMessagesRoute || isModerationRoute
              ? ' app-layout__container--wide'
              : isFeedRoute
                ? ' app-layout__container--feed'
                : ''
          }`}
        >
          <Suspense fallback={<RouteFallback />}>
            {isMessagesRoute ? (
              <Outlet />
            ) : (
              <div key={location.pathname} className='app-route-stage'>
                <Outlet />
              </div>
            )}
          </Suspense>
          {!isMessagesRoute && <AppFooter />}
        </div>
      </main>

      <nav
        ref={mobileNavRef}
        className={`mobile-nav${scrubMobileKey ? ' mobile-nav--scrubbing' : ''}`}
        data-indicator-ready={isMobileNavIndicatorReady ? 'true' : 'false'}
        aria-label='Navegacion movil'
        onTouchStart={handleMobileNavTouchStart}
        onTouchMove={handleMobileNavTouchMove}
        onTouchEnd={handleMobileNavTouchEnd}
        onTouchCancel={handleMobileNavTouchCancel}
      >
        <span
          className='mobile-nav__indicator'
          style={mobileNavIndicatorStyle}
          aria-hidden='true'
        />
        {MOBILE_NAV_ITEMS.slice(0, 2).map(({ key, to, label, icon: Icon, end }) => {
          const isVisualActive = visualMobileKey === key
          const isRouteActive = activeMobileKey === key
          return (
            <NavLink
              key={key}
              ref={registerMobileNavItem(key)}
              to={to}
              end={end}
              onClick={(event) => {
                if (Date.now() < scrubStateRef.current.suppressClickUntil) {
                  event.preventDefault()
                  return
                }
                if (to === '/' && location.pathname === '/') {
                  event.preventDefault()
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                  window.dispatchEvent(new CustomEvent('loop:feed-refresh'))
                }
              }}
              className={({ isActive }) =>
                `mobile-nav__link${isVisualActive || (!scrubMobileKey && (isActive || isRouteActive)) ? ' mobile-nav__link--active' : ''}`
              }
            >
              <span className='mobile-nav__icon-wrap'>
                <Icon size={20} strokeWidth={isVisualActive ? 2.25 : 2} className='mobile-nav__icon' />
              </span>
              <span className='mobile-nav__label'>{label}</span>
            </NavLink>
          )
        })}

        <div className='mobile-nav__create-slot'>
          <button
            type='button'
            className='mobile-nav__create'
            onClick={handleOpenCreateModal}
            aria-label='Crear publicación'
          >
            <Plus size={22} strokeWidth={2.5} aria-hidden='true' />
          </button>
        </div>

        {MOBILE_NAV_ITEMS.slice(2).map(({ key, to, label, icon: Icon, end }) => {
          const isVisualActive = visualMobileKey === key
          const isRouteActive = activeMobileKey === key
          return (
            <NavLink
              key={key}
              ref={registerMobileNavItem(key)}
              to={to}
              end={end}
              onClick={(event) => {
                if (Date.now() < scrubStateRef.current.suppressClickUntil) {
                  event.preventDefault()
                  return
                }
              }}
              className={({ isActive }) =>
                `mobile-nav__link${isVisualActive || (!scrubMobileKey && (isActive || isRouteActive)) ? ' mobile-nav__link--active' : ''}`
              }
            >
              <span className='mobile-nav__icon-wrap'>
                <Icon size={20} strokeWidth={isVisualActive ? 2.25 : 2} className='mobile-nav__icon' />
                {to === '/messages' && unreadMessagesCount > 0 && (
                  <span className='mobile-nav__badge'>{messagesBadgeText}</span>
                )}
              </span>
              <span className='mobile-nav__label'>{label}</span>
            </NavLink>
          )
        })}
      </nav>

      <CreatePostModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onPostCreated={handleModalPostCreated}
      />

      <LogoutConfirmModal
        isOpen={showLogoutModal}
        onCancel={() => setShowLogoutModal(false)}
        onConfirm={handleConfirmLogout}
      />

      <ScrollToTopButton disabled={isMessagesRoute} />
      <PostViewerModal />
      <LegalAcceptanceGate />
    </div>
    </PostViewerProvider>
    </ToastProvider>
  )
}
