import { useRef } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Bell, PenSquare, LogOut, Shield } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useNotifications } from '../../context/NotificationContext'
import { useUnreadMessages } from '../../context/UnreadMessagesContext'
import { useTheme } from '../../context/ThemeContext'
import { NAV_ITEMS } from './navItems'
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator'
import { resolveDesktopNavKey } from '../../utils/navigationConfig'
import AmbientCrystalBackdrop from './AmbientCrystalBackdrop'
import './Sidebar.css'

const STAFF_ROLES = new Set([
  'community_moderator',
  'analyst',
  'junior_moderator',
  'moderator',
  'admin',
  'superadmin'
])

export default function Sidebar({ onLogoutRequest, onBrandClick }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const isStaff = STAFF_ROLES.has(user?.rol)
  const { unreadCount } = useNotifications()
  const { unreadMessagesCount } = useUnreadMessages()
  const { resolvedTheme } = useTheme()
  const logoSrc = resolvedTheme === 'light' ? '/loop-wordmark-dark.png' : '/loop-wordmark.png'
  const badgeText = unreadCount > 99 ? '99+' : String(unreadCount)
  const messagesBadgeText =
    unreadMessagesCount > 99 ? '99+' : String(unreadMessagesCount)

  // Orden principal en PC: Inicio, Explorar, Comunidades, Mensajes, Notificaciones, Perfil, Configuracion
  const primaryBeforeNotif = NAV_ITEMS.filter((item) =>
    ['/', '/explore', '/communities', '/messages'].includes(item.to)
  )
  const secondaryAfterNotif = NAV_ITEMS.filter(
    (item) => !['/', '/explore', '/communities', '/messages'].includes(item.to)
  )

  const ROUTE_TO_KEY = {
    '/': 'home',
    '/explore': 'explore',
    '/communities': 'communities',
    '/messages': 'messages',
    '/profile': 'profile',
    '/settings': 'settings'
  }
  const sidebarNavRef = useRef(null)
  const activeNavKey = resolveDesktopNavKey(location.pathname, { isStaff })
  const sidebarItemCount = primaryBeforeNotif.length + 1 + secondaryAfterNotif.length + (isStaff ? 1 : 0)
  const {
    registerItem: registerSidebarItem,
    indicatorStyle: sidebarIndicatorStyle,
    isReady: isSidebarIndicatorReady
  } = useSlidingIndicator({
    containerRef: sidebarNavRef,
    activeKey: activeNavKey,
    itemCount: sidebarItemCount,
    insetX: 0,
    insetY: 0
  })

  function handleCreatePostClick() {
    navigate('/', { state: { focusComposer: Date.now() } })
  }

  return (
    <aside className='sidebar' aria-label='Navegacion principal'>
      <AmbientCrystalBackdrop variant='sidebar' />
      <div className='sidebar__top'>
        <Link
          to='/'
          className='sidebar__brand'
          aria-label='Ir al inicio de LOOP'
          onClick={onBrandClick}
        >
          <img
            src={logoSrc}
            alt='LOOP'
            className='sidebar__brand-img'
          />
        </Link>

        <nav
          ref={sidebarNavRef}
          className='sidebar__nav'
          data-indicator-ready={isSidebarIndicatorReady ? 'true' : 'false'}
        >
          <span
            className='sidebar__indicator'
            style={sidebarIndicatorStyle}
            aria-hidden='true'
          />
          {primaryBeforeNotif.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              ref={registerSidebarItem(ROUTE_TO_KEY[to])}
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
                `sidebar__link${isActive ? ' sidebar__link--active' : ''}`
              }
            >
              <Icon size={20} strokeWidth={2} className='sidebar__icon' />
              <span>{to === '/' ? 'Inicio' : label}</span>
              {to === '/messages' && unreadMessagesCount > 0 && (
                <span className='sidebar__badge'>{messagesBadgeText}</span>
              )}
            </NavLink>
          ))}

          <NavLink
            ref={registerSidebarItem('notifications')}
            to='/notifications'
            className={({ isActive }) =>
              `sidebar__link${isActive ? ' sidebar__link--active' : ''}`
            }
          >
            <Bell size={20} strokeWidth={2} className='sidebar__icon' />
            <span>Notificaciones</span>
            {unreadCount > 0 && (
              <span className='sidebar__badge'>{badgeText}</span>
            )}
          </NavLink>

          {secondaryAfterNotif.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              ref={registerSidebarItem(ROUTE_TO_KEY[to])}
              to={to}
              end={end}
              className={({ isActive }) =>
                `sidebar__link${isActive ? ' sidebar__link--active' : ''}`
              }
            >
              <Icon size={20} strokeWidth={2} className='sidebar__icon' />
              <span>{label}</span>
            </NavLink>
          ))}

          {isStaff && (
            <NavLink
              ref={registerSidebarItem('moderation')}
              to='/moderation'
              className={({ isActive }) =>
                `sidebar__link${isActive ? ' sidebar__link--active' : ''}`
              }
            >
              <Shield size={20} strokeWidth={2} className='sidebar__icon' />
              <span>Moderación</span>
            </NavLink>
          )}
        </nav>

        <button type='button' className='sidebar__cta' onClick={handleCreatePostClick}>
          <PenSquare size={18} strokeWidth={2} />
          <span>Crear publicacion</span>
        </button>
      </div>

      <button type='button' className='sidebar__logout' onClick={onLogoutRequest}>
        <LogOut size={18} strokeWidth={2} />
        <span>Cerrar sesion</span>
      </button>
    </aside>
  )
}
