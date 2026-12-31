import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, Check, LogOut, MessageSquareLock, Monitor, Moon, Palette, ShieldBan, Sparkles, Sun, Trash2, VolumeX } from 'lucide-react'
import { useTheme } from '../../context/ThemeContext'
import { useAuth } from '../../context/AuthContext'
import { getBlockedUsers, unblockUser } from '../../services/moderationService'
import { getMutedUsers, unmuteUser, updateMyPreferences } from '../../services/userService'
import { deleteMyAccount, logoutAllSessions } from '../../services/authService'
import './SettingsScreen.css'

const DM_PRIVACY_OPTIONS = [
  { id: 'all', label: 'Todos', description: 'Cualquier persona en LOOP puede iniciar una conversación contigo.' },
  { id: 'following', label: 'Personas que sigo', description: 'Solo las cuentas a las que seguís pueden enviarte nuevos mensajes.' },
  { id: 'none', label: 'Nadie', description: 'Nadie podrá iniciar nuevas conversaciones directas con tu cuenta.' }
]

const NOTIFICATION_CATEGORIES = [
  { key: 'likes', label: 'Me gusta', description: 'Cuando alguien indica que le gusta una publicación tuya.' },
  { key: 'comments', label: 'Comentarios', description: 'Cuando comentan tus publicaciones.' },
  { key: 'mentions', label: 'Menciones', description: 'Cuando te mencionan con @username en publicaciones o comentarios.' },
  { key: 'follows', label: 'Nuevos seguidores', description: 'Cuando alguien comienza a seguirte.' },
  { key: 'messages', label: 'Mensajes privados', description: 'Alertas in-app cuando recibís nuevos mensajes.' },
  { key: 'reposts', label: 'Reposts', description: 'Cuando alguien repostea una publicación tuya.' }
]

const THEME_OPTIONS = [
  {
    id: 'auto',
    label: 'Automático',
    description: 'Sigue la preferencia de apariencia de tu sistema operativo.',
    icon: Monitor
  },
  {
    id: 'light',
    label: 'Claro',
    description: 'Interfaz luminosa y minimalista con tarjetas blancas.',
    icon: Sun
  },
  {
    id: 'dark',
    label: 'Oscuro',
    description: 'Tema oscuro clásico de LOOP.',
    icon: Moon
  }
]

export default function SettingsScreen() {
  const {
    themePreference,
    resolvedTheme,
    accentTheme,
    accentThemes,
    setThemePreference,
    setAccentTheme
  } = useTheme()
  const { user, setUser, refreshUser, logout } = useAuth()
  const navigate = useNavigate()
  const [blockedUsers, setBlockedUsers] = useState([])
  const [loadingBlocked, setLoadingBlocked] = useState(true)
  const [blockedError, setBlockedError] = useState('')
  const [mutedUsers, setMutedUsers] = useState([])
  const [loadingMuted, setLoadingMuted] = useState(true)
  const [mutedError, setMutedError] = useState('')
  const [dmPrivacy, setDmPrivacy] = useState(user?.dm_privacy || 'all')
  const [notifPrefs, setNotifPrefs] = useState(() => ({
    likes: user?.notification_preferences?.likes !== false,
    comments: user?.notification_preferences?.comments !== false,
    mentions: user?.notification_preferences?.mentions !== false,
    follows: user?.notification_preferences?.follows !== false,
    messages: user?.notification_preferences?.messages !== false,
    reposts: user?.notification_preferences?.reposts !== false
  }))
  const [savingPrefs, setSavingPrefs] = useState(false)
  const [prefsFeedback, setPrefsFeedback] = useState('')
  const [prefsError, setPrefsError] = useState('')
  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false)
  const [loggingOutAll, setLoggingOutAll] = useState(false)
  const [logoutAllError, setLogoutAllError] = useState('')
  const [deleteStep, setDeleteStep] = useState(0)
  const [deletePhrase, setDeletePhrase] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  useEffect(() => {
    Promise.resolve().then(() => {
      if (user?.dm_privacy) setDmPrivacy(user.dm_privacy)
      if (user?.notification_preferences) {
        setNotifPrefs({
          likes: user.notification_preferences.likes !== false,
          comments: user.notification_preferences.comments !== false,
          mentions: user.notification_preferences.mentions !== false,
          follows: user.notification_preferences.follows !== false,
          messages: user.notification_preferences.messages !== false,
          reposts: user.notification_preferences.reposts !== false
        })
      }
    })
  }, [user?.dm_privacy, user?.notification_preferences])

  useEffect(() => {
    let active = true
    getBlockedUsers()
      .then((list) => {
        if (active) setBlockedUsers(list)
      })
      .catch((err) => {
        if (active) setBlockedError(err?.message || 'No se pudo cargar la lista de bloqueados')
      })
      .finally(() => {
        if (active) setLoadingBlocked(false)
      })
    getMutedUsers()
      .then((list) => {
        if (active) setMutedUsers(list)
      })
      .catch((err) => {
        if (active) setMutedError(err?.message || 'No se pudo cargar la lista de silenciados')
      })
      .finally(() => {
        if (active) setLoadingMuted(false)
      })
    return () => { active = false }
  }, [])

  async function handleDmPrivacyChange(nextValue) {
    const prev = dmPrivacy
    setDmPrivacy(nextValue)
    setSavingPrefs(true)
    setPrefsError('')
    setPrefsFeedback('')
    try {
      const res = await updateMyPreferences({ dm_privacy: nextValue })
      if (res?.data?.user) setUser(res.data.user)
      setPrefsFeedback('Privacidad de mensajes guardada.')
    } catch (err) {
      setDmPrivacy(prev)
      setPrefsError(err?.message || 'No se pudo guardar la privacidad de mensajes')
    } finally {
      setSavingPrefs(false)
    }
  }

  async function handleToggleNotifPref(key) {
    const nextPrefs = { ...notifPrefs, [key]: !notifPrefs[key] }
    const prevPrefs = notifPrefs
    setNotifPrefs(nextPrefs)
    setSavingPrefs(true)
    setPrefsError('')
    setPrefsFeedback('')
    try {
      const res = await updateMyPreferences({ notification_preferences: { [key]: nextPrefs[key] } })
      if (res?.data?.user) setUser(res.data.user)
      setPrefsFeedback('Preferencia de notificaciones actualizada.')
    } catch (err) {
      setNotifPrefs(prevPrefs)
      setPrefsError(err?.message || 'No se pudo actualizar la preferencia')
    } finally {
      setSavingPrefs(false)
    }
  }

  async function handleUnmute(targetId) {
    setMutedError('')
    try {
      await unmuteUser(targetId)
      setMutedUsers((prev) => prev.filter((u) => String(u._id) !== String(targetId)))
      if (typeof refreshUser === 'function') refreshUser({ retryOnFailure: false, force: true })
    } catch (err) {
      setMutedError(err?.message || 'No se pudo quitar el silencio al usuario')
    }
  }

  async function handleLogoutAllSessions() {
    setLoggingOutAll(true)
    setLogoutAllError('')
    try {
      await logoutAllSessions()
      logout()
      navigate('/login', { replace: true })
    } catch (err) {
      setLogoutAllError(err?.message || 'No se pudieron cerrar todas las sesiones')
    } finally {
      setLoggingOutAll(false)
    }
  }

  async function handleUnblock(targetId) {
    setBlockedError('')
    try {
      await unblockUser(targetId)
      setBlockedUsers((prev) => prev.filter((u) => String(u._id) !== String(targetId)))
    } catch (err) {
      setBlockedError(err?.message || 'No se pudo desbloquear al usuario')
    }
  }

  return (
    <section className='loop-page settings-page'>
      <header className='settings-header'>
        <h1 className='settings-header__title'>Configuración</h1>
        <p className='settings-header__subtitle'>
          Personalizá cómo se ve LOOP en este dispositivo.
        </p>
      </header>

      <div className='settings-card'>
        <div className='settings-card__header'>
          <h2 className='settings-card__title'>Modo de apariencia</h2>
          <p className='settings-card__desc'>
            Elegí entre modo automático, claro u oscuro. Tu preferencia se guarda en este navegador.
          </p>
        </div>

        <div
          className='theme-options'
          role='radiogroup'
          aria-label='Selector de modo de apariencia'
        >
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon
            const isSelected = themePreference === option.id
            return (
              <button
                key={option.id}
                type='button'
                role='radio'
                aria-checked={isSelected}
                className={`theme-option${isSelected ? ' theme-option--selected' : ''}`}
                onClick={() => setThemePreference(option.id)}
              >
                <span className='theme-option__icon' aria-hidden='true'>
                  <Icon size={20} strokeWidth={2} />
                </span>
                <div className='theme-option__body'>
                  <span className='theme-option__label'>
                    {option.label}
                    {option.id === 'auto' && (
                      <span className='theme-option__badge'>
                        {resolvedTheme === 'light' ? 'Claro' : 'Oscuro'}
                      </span>
                    )}
                  </span>
                  <span className='theme-option__desc'>{option.description}</span>
                </div>
                <span
                  className={`theme-option__check${isSelected ? ' theme-option__check--active' : ''}`}
                  aria-hidden='true'
                >
                  {isSelected && <Check size={14} strokeWidth={3} />}
                </span>
              </button>
            )
          })}
        </div>

        <div className='settings-divider' />

        <div className='settings-card__header'>
          <h3 className='settings-card__subtitle'>
            <Palette size={17} strokeWidth={2} aria-hidden='true' />
            <span>Color ambiental</span>
          </h3>
          <p className='settings-card__desc'>
            Personalizá los reflejos cristalinos, líneas ambientales y acentos sin cambiar la estructura de LOOP.
          </p>
        </div>

        <div
          className='accent-grid'
          role='radiogroup'
          aria-label='Selector de color ambiental'
        >
          {accentThemes.map((accent) => {
            const isSelected = accentTheme === accent.id
            return (
              <button
                key={accent.id}
                type='button'
                role='radio'
                aria-checked={isSelected}
                className={`accent-swatch${isSelected ? ' accent-swatch--selected' : ''}`}
                onClick={() => setAccentTheme(accent.id)}
              >
                <div
                  className='accent-swatch__preview'
                  data-theme={resolvedTheme}
                  data-accent={accent.id}
                  aria-hidden='true'
                >
                  <div className='accent-swatch__halo' />
                  <svg className='accent-swatch__wave' viewBox='0 0 180 96' preserveAspectRatio='none'>
                    <path
                      d='M 58 96 C 92 74, 118 46, 180 28 L 180 96 Z'
                      fill='var(--ambient-wave-br-peak)'
                      opacity='0.55'
                    />
                    <path
                      d='M 62 96 C 95 75, 121 48, 180 31'
                      stroke='var(--ambient-rim-strong)'
                      strokeWidth='1.4'
                      fill='none'
                      opacity='0.78'
                    />
                    <path
                      d='M 0 26 C 55 12, 110 38, 180 18'
                      stroke='var(--ambient-line-primary)'
                      strokeWidth='0.9'
                      fill='none'
                      opacity='0.28'
                    />
                  </svg>
                  <div className='accent-swatch__mini-sidebar'>
                    <span className='accent-swatch__mini-pill' />
                    <span className='accent-swatch__mini-bar' />
                  </div>
                  <div className='accent-swatch__mini-card'>
                    <span className='accent-swatch__mini-line accent-swatch__mini-line--short' />
                    <span className='accent-swatch__mini-line' />
                    <span className='accent-swatch__mini-cta' />
                  </div>
                </div>

                <div className='accent-swatch__footer'>
                  <div className='accent-swatch__meta'>
                    <span className='accent-swatch__name'>
                      {accent.label}
                      {accent.id === 'violet' && (
                        <span className='accent-swatch__default-tag'>Original</span>
                      )}
                    </span>
                    <span className='accent-swatch__desc'>{accent.description}</span>
                  </div>
                  <span
                    className={`theme-option__check${isSelected ? ' theme-option__check--active' : ''}`}
                    aria-hidden='true'
                  >
                    {isSelected && <Check size={14} strokeWidth={3} />}
                  </span>
                </div>
              </button>
            )
          })}
        </div>

        {import.meta.env.DEV && (
          <div className='settings-dev-banner'>
            <div className='settings-dev-banner__copy'>
              <Sparkles size={16} strokeWidth={2} aria-hidden='true' />
              <span>Previsualización local: compará los 6 temas en claro y oscuro en una sola vista.</span>
            </div>
            <Link to='/dev/themes' className='settings-dev-banner__link'>
              Abrir comparador local
            </Link>
          </div>
        )}
      </div>

      <div className='settings-card'>
        <div className='settings-card__header'>
          <h2 className='settings-card__title'>
            <MessageSquareLock size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Privacidad de mensajes directos
          </h2>
          <p className='settings-card__desc'>
            Elegí quién puede iniciar nuevas conversaciones directas contigo. Los bloqueos siempre tienen prioridad.
          </p>
        </div>

        <div className='theme-options' role='radiogroup' aria-label='Quién puede enviarte mensajes directos'>
          {DM_PRIVACY_OPTIONS.map((option) => {
            const isSelected = dmPrivacy === option.id
            return (
              <button
                key={option.id}
                type='button'
                role='radio'
                aria-checked={isSelected}
                disabled={savingPrefs}
                className={`theme-option${isSelected ? ' theme-option--selected' : ''}`}
                onClick={() => handleDmPrivacyChange(option.id)}
              >
                <div className='theme-option__body'>
                  <span className='theme-option__label'>{option.label}</span>
                  <span className='theme-option__desc'>{option.description}</span>
                </div>
                <span className={`theme-option__check${isSelected ? ' theme-option__check--active' : ''}`} aria-hidden='true'>
                  {isSelected && <Check size={14} strokeWidth={3} />}
                </span>
              </button>
            )
          })}
        </div>

        <div className='settings-divider' />

        <div className='settings-card__header'>
          <h2 className='settings-card__title'>
            <Bell size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Preferencias de notificaciones (dentro de LOOP)
          </h2>
          <p className='settings-card__desc'>
            Controlá qué alertas querés recibir en tu bandeja de notificaciones de la plataforma.
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          {NOTIFICATION_CATEGORIES.map((cat) => {
            const enabled = Boolean(notifPrefs[cat.key])
            return (
              <button
                key={cat.key}
                type='button'
                role='switch'
                aria-checked={enabled}
                disabled={savingPrefs}
                className={`theme-option${enabled ? ' theme-option--selected' : ''}`}
                onClick={() => handleToggleNotifPref(cat.key)}
              >
                <div className='theme-option__body'>
                  <span className='theme-option__label'>{cat.label}</span>
                  <span className='theme-option__desc'>{cat.description}</span>
                </div>
                <span className={`theme-option__check${enabled ? ' theme-option__check--active' : ''}`} aria-hidden='true'>
                  {enabled && <Check size={14} strokeWidth={3} />}
                </span>
              </button>
            )
          })}
        </div>

        {prefsFeedback && <p className='settings-card__desc' style={{ color: 'var(--primary-soft)', marginTop: '0.6rem' }}>{prefsFeedback}</p>}
        {prefsError && <p className='settings-card__desc' style={{ color: 'var(--error, #f87171)', marginTop: '0.6rem' }}>{prefsError}</p>}
      </div>

      <div className='settings-card'>
        <div className='settings-card__header'>
          <h2 className='settings-card__title'>
            <VolumeX size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Usuarios silenciados
          </h2>
          <p className='settings-card__desc'>
            Silenciar oculta publicaciones o notificaciones sin notificar a la otra persona ni bloquear su perfil.
          </p>
        </div>

        {mutedError && <p className='settings-card__desc' style={{ color: 'var(--error, #f87171)' }}>{mutedError}</p>}

        {loadingMuted ? (
          <p className='settings-card__desc'>Cargando usuarios silenciados...</p>
        ) : mutedUsers.length === 0 ? (
          <p className='settings-card__desc'>No tenés usuarios silenciados.</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {mutedUsers.map((u) => (
              <li
                key={u._id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                  padding: '0.6rem 0.75rem',
                  borderRadius: 10,
                  border: '1px solid var(--border-color, var(--border))'
                }}
              >
                <div>
                  <Link to={`/users/${u._id}`} style={{ color: 'var(--text)', textDecoration: 'none', fontWeight: 600 }}>
                    {u.nombre}
                  </Link>{' '}
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    @{u.username || 'usuario'}
                  </span>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {[
                      u.mute_posts ? 'Publicaciones silenciadas' : null,
                      u.mute_notifications ? 'Notificaciones silenciadas' : null
                    ].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <button
                  type='button'
                  className='theme-option'
                  style={{ width: 'auto', padding: '0.35rem 0.75rem' }}
                  onClick={() => handleUnmute(u._id)}
                >
                  Quitar silencio
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className='settings-card'>
        <div className='settings-card__header'>
          <h2 className='settings-card__title'>
            <ShieldBan size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Usuarios bloqueados
          </h2>
          <p className='settings-card__desc'>
            Los usuarios bloqueados no pueden interactuar contigo ni enviarte mensajes directos.
          </p>
        </div>

        {blockedError && <p className='settings-card__desc' style={{ color: '#f87171' }}>{blockedError}</p>}

        {loadingBlocked ? (
          <p className='settings-card__desc'>Cargando usuarios bloqueados...</p>
        ) : blockedUsers.length === 0 ? (
          <p className='settings-card__desc'>No tenés usuarios bloqueados.</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {blockedUsers.map((u) => (
              <li
                key={u._id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0.6rem 0.75rem',
                  borderRadius: 10,
                  border: '1px solid var(--border-color, #27272a)'
                }}
              >
                <div>
                  <strong>{u.nombre}</strong>{' '}
                  <span style={{ color: 'var(--text-secondary, #a1a1aa)', fontSize: '0.85rem' }}>
                    @{u.username || 'usuario'}
                  </span>
                </div>
                <button
                  type='button'
                  className='theme-option'
                  style={{ width: 'auto', padding: '0.35rem 0.75rem' }}
                  onClick={() => handleUnblock(u._id)}
                >
                  Desbloquear
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className='settings-card'>
        <div className='settings-card__header'>
          <h2 className='settings-card__title'>
            <LogOut size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Seguridad · Cerrar todas las sesiones
          </h2>
          <p className='settings-card__desc'>
            Invalidá los tokens de acceso activos en todos los navegadores y dispositivos. Tendrás que volver a iniciar sesión.
          </p>
        </div>

        {!confirmLogoutAll ? (
          <button
            type='button'
            className='theme-option'
            style={{ width: 'auto' }}
            onClick={() => { setConfirmLogoutAll(true); setLogoutAllError('') }}
          >
            Cerrar sesión en todos los dispositivos
          </button>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <p className='settings-card__desc'>
              <strong>¿Confirmás cerrar todas las sesiones activas?</strong> Se revocarán todos tus tokens vigentes y se cerrará también tu sesión actual.
            </p>
            {logoutAllError && <p style={{ margin: 0, color: 'var(--error)', fontSize: '0.85rem' }}>{logoutAllError}</p>}
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button type='button' className='theme-option' style={{ width: 'auto' }} disabled={loggingOutAll} onClick={() => setConfirmLogoutAll(false)}>
                Cancelar
              </button>
              <button
                type='button'
                disabled={loggingOutAll}
                className='theme-option'
                style={{ width: 'auto', borderColor: 'var(--error-border)', color: 'var(--error)', fontWeight: 600 }}
                onClick={handleLogoutAllSessions}
              >
                {loggingOutAll ? 'Cerrando sesiones...' : 'Confirmar cierre global'}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className='settings-card'>
        <div className='settings-card__header'>
          <h2 className='settings-card__title'>Documentos legales</h2>
          <p className='settings-card__desc'>
            Consultá las condiciones vigentes de LOOP en cualquier momento.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', fontSize: '0.88rem' }}>
          <Link to='/legal/terms'>Bases y Condiciones</Link>
          <Link to='/legal/privacy'>Política de Privacidad</Link>
          <Link to='/legal/guidelines'>Normas de Comunidad</Link>
        </div>
      </div>

      <div className='settings-card'>
        <div className='settings-card__header'>
          <h2 className='settings-card__title' style={{ color: 'var(--error, #f87171)' }}>
            <Trash2 size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Cuenta · Eliminar cuenta
          </h2>
          <p className='settings-card__desc'>
            Podés eliminar tu cuenta de forma autogestionada. Se anonimizarán tus datos personales y se cerrarán todas tus sesiones.
          </p>
        </div>

        {deleteStep === 0 && (
          <button
            type='button'
            className='theme-option'
            style={{ width: 'auto', borderColor: 'var(--error-border)', color: 'var(--error)' }}
            onClick={() => { setDeleteStep(1); setDeletePhrase(''); setDeleteError('') }}
          >
            Eliminar mi cuenta
          </button>
        )}

        {deleteStep === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <p className='settings-card__desc'>
              <strong>¿Estás seguro de que querés eliminar tu cuenta de LOOP?</strong> Perderás el acceso a tu perfil y a las funcionalidades de la plataforma. Esta acción no se puede deshacer una vez completado el proceso.
            </p>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button type='button' className='theme-option' style={{ width: 'auto' }} onClick={() => setDeleteStep(0)}>Cancelar</button>
              <button type='button' className='theme-option' style={{ width: 'auto', borderColor: 'var(--error-border)', color: 'var(--error)' }} onClick={() => setDeleteStep(2)}>
                Continuar con la eliminación
              </button>
            </div>
          </div>
        )}

        {deleteStep === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <p className='settings-card__desc'>
              Para confirmar, escribí exactamente: <code>quiero eliminar mi cuenta</code>
            </p>
            <input
              type='text'
              value={deletePhrase}
              onChange={(e) => setDeletePhrase(e.target.value)}
              placeholder='quiero eliminar mi cuenta'
              style={{ padding: '0.55rem 0.75rem', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--glass-input-bg)', color: 'var(--text)' }}
            />
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button type='button' className='theme-option' style={{ width: 'auto' }} onClick={() => setDeleteStep(0)}>Cancelar</button>
              <button
                type='button'
                disabled={deletePhrase !== 'quiero eliminar mi cuenta'}
                className='theme-option'
                style={{ width: 'auto', borderColor: 'var(--error-border)', color: 'var(--error)', opacity: deletePhrase === 'quiero eliminar mi cuenta' ? 1 : 0.45 }}
                onClick={() => setDeleteStep(3)}
              >
                Confirmar frase
              </button>
            </div>
          </div>
        )}

        {deleteStep === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <p className='settings-card__desc'>
              <strong>Confirmación final:</strong> al presionar el botón, tu cuenta será desactivada y anonimizada inmediatamente.
            </p>
            {deleteError && <p style={{ margin: 0, color: 'var(--error)', fontSize: '0.85rem' }}>{deleteError}</p>}
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
              <button type='button' className='theme-option' style={{ width: 'auto' }} disabled={deleting} onClick={() => setDeleteStep(0)}>Cancelar</button>
              <button
                type='button'
                disabled={deleting}
                className='theme-option'
                style={{ width: 'auto', background: 'var(--error-bg)', borderColor: 'var(--error-border)', color: 'var(--error)', fontWeight: 600 }}
                onClick={async () => {
                  setDeleting(true)
                  setDeleteError('')
                  try {
                    await deleteMyAccount(deletePhrase)
                    logout()
                    navigate('/login', { replace: true })
                  } catch (err) {
                    setDeleteError(err?.message || 'No se pudo eliminar la cuenta')
                  } finally {
                    setDeleting(false)
                  }
                }}
              >
                {deleting ? 'Eliminando...' : 'Eliminar definitivamente'}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
