import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Bell, LogOut, Menu, PenSquare, Search, Settings, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useNotifications } from '../../context/NotificationContext'
import { useUnreadMessages } from '../../context/UnreadMessagesContext'
import { PostViewerProvider } from '../../context/PostViewerContext'
import { searchUsers } from '../../services/userService'
import Avatar from '../UI/Avatar'
import PostViewerModal from '../Post/PostViewerModal'
import Sidebar from './Sidebar'
import { NAV_ITEMS } from './navItems'
import LogoutConfirmModal from './LogoutConfirmModal'
import LegalAcceptanceGate from '../Legal/LegalAcceptanceGate'
import AppFooter from './AppFooter'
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
  const mobileBottomItems = NAV_ITEMS.filter((item) => item.to !== '/settings')
  const badgeText = unreadCount > 99 ? '99+' : String(unreadCount)
  const messagesBadgeText =
    unreadMessagesCount > 99 ? '99+' : String(unreadMessagesCount)

  function handleBrandClick(event) {
    if (location.pathname === '/') {
      event.preventDefault()
      window.location.reload()
    }
  }

  function handleCreatePostClick() {
    navigate('/', { state: { focusComposer: Date.now() } })
  }

  function handleConfirmLogout() {
    setShowLogoutModal(false)
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <PostViewerProvider>
    <div className='app-layout'>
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

          <div className='desktop-topbar__actions'>
            <NavLink
              to='/notifications'
              className={({ isActive }) =>
                `desktop-topbar__icon-btn${isActive ? ' desktop-topbar__icon-btn--active' : ''}`
              }
              aria-label='Notificaciones'
              title='Notificaciones'
            >
              <Bell size={19} strokeWidth={2} />
              {unreadCount > 0 && (
                <span className='desktop-topbar__badge'>{badgeText}</span>
              )}
            </NavLink>

            <NavLink
              to='/profile'
              className={({ isActive }) =>
                `desktop-topbar__profile-btn${isActive ? ' desktop-topbar__profile-btn--active' : ''}`
              }
              aria-label='Mi perfil'
              title={user?.nombre || 'Mi perfil'}
            >
              <Avatar name={user?.nombre || 'Usuario'} avatarUrl={user?.avatar_url} size='sm' />
            </NavLink>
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
            className='mobile-header__create'
            onClick={handleCreatePostClick}
            aria-label='Crear publicacion'
          >
            <PenSquare size={17} strokeWidth={2} />
          </button>

          <button
            type='button'
            className={`mobile-header__menu${mobileMenuOpen ? ' mobile-header__menu--open' : ''}`}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Cerrar menu' : 'Abrir menu'}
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
              <span>Configuracion</span>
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
              <span>Cerrar sesion</span>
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
            <Outlet />
          </Suspense>
          {!isMessagesRoute && <AppFooter />}
        </div>
      </main>

      <nav className='mobile-nav' aria-label='Navegacion movil'>
        {mobileBottomItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={(event) => {
              if (to === '/' && location.pathname === '/') {
                event.preventDefault()
                window.scrollTo({ top: 0, behavior: 'smooth' })
                window.dispatchEvent(new CustomEvent('loop:feed-refresh'))
              }
            }}
            className={({ isActive }) =>
              `mobile-nav__link${isActive ? ' mobile-nav__link--active' : ''}`
            }
          >
            <span className='mobile-nav__icon-wrap'>
              <Icon size={20} strokeWidth={2} />
              {to === '/messages' && unreadMessagesCount > 0 && (
                <span className='mobile-nav__badge'>{messagesBadgeText}</span>
              )}
            </span>
            <span className='mobile-nav__label'>{label}</span>
          </NavLink>
        ))}
      </nav>

      <LogoutConfirmModal
        isOpen={showLogoutModal}
        onCancel={() => setShowLogoutModal(false)}
        onConfirm={handleConfirmLogout}
      />

      <PostViewerModal />
      <LegalAcceptanceGate />
    </div>
    </PostViewerProvider>
  )
}
