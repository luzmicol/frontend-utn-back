import { useEffect, useState } from 'react'
import { Check, Monitor, Moon, Sun, ShieldBan } from 'lucide-react'
import { useTheme } from '../../context/ThemeContext'
import { getBlockedUsers, unblockUser } from '../../services/moderationService'
import './SettingsScreen.css'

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
  const { themePreference, resolvedTheme, setThemePreference } = useTheme()
  const [blockedUsers, setBlockedUsers] = useState([])
  const [loadingBlocked, setLoadingBlocked] = useState(true)
  const [blockedError, setBlockedError] = useState('')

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
    return () => { active = false }
  }, [])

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
          <h2 className='settings-card__title'>Apariencia</h2>
          <p className='settings-card__desc'>
            Elegí entre modo automático, claro u oscuro. Tu preferencia se guarda en este navegador.
          </p>
        </div>

        <div
          className='theme-options'
          role='radiogroup'
          aria-label='Selector de apariencia'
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
    </section>
  )
}
