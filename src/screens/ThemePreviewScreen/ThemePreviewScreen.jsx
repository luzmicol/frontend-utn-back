import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  Bell,
  Bookmark,
  Check,
  Compass,
  Heart,
  Home,
  MessageCircle,
  Moon,
  PenSquare,
  Repeat2,
  Search,
  Sparkles,
  Sun,
  Users
} from 'lucide-react'
import { useTheme } from '../../context/ThemeContext'
import AmbientCrystalBackdrop from '../../Components/Layout/AmbientCrystalBackdrop'
import './ThemePreviewScreen.css'

function ThemeSpecimenCard({ accent, mode, isActiveGlobal, onApply }) {
  return (
    <article
      className={`theme-specimen${isActiveGlobal ? ' theme-specimen--active' : ''}`}
    >
      <div className='theme-specimen__bar'>
        <div className='theme-specimen__title-group'>
          <span className='theme-specimen__name'>{accent.label}</span>
          <span className='theme-specimen__mode-pill'>
            {mode === 'light' ? <Sun size={12} /> : <Moon size={12} />}
            <span>{mode === 'light' ? 'Claro' : 'Oscuro'}</span>
          </span>
          {accent.id === 'violet' && (
            <span className='theme-specimen__origin-pill'>Original</span>
          )}
        </div>

        <button
          type='button'
          className={`theme-specimen__apply${isActiveGlobal ? ' theme-specimen__apply--current' : ''}`}
          onClick={() => onApply(accent.id, mode)}
        >
          {isActiveGlobal ? (
            <>
              <Check size={13} strokeWidth={2.8} />
              <span>Activo</span>
            </>
          ) : (
            <span>Aplicar</span>
          )}
        </button>
      </div>

      {/* Contenedor real con data-theme + data-accent usando los tokens reales de LOOP */}
      <div
        className='theme-specimen__stage'
        data-theme={mode}
        data-accent={accent.id}
      >
        <AmbientCrystalBackdrop scoped />

        <aside className='theme-specimen__sidebar'>
          <AmbientCrystalBackdrop variant='sidebar' />
          <div className='theme-specimen__sb-inner'>
            <div className='theme-specimen__brand'>Loop</div>
            <div className='theme-specimen__nav'>
              <span className='theme-specimen__nav-item theme-specimen__nav-item--active'>
                <Home size={12} />
                <span>Inicio</span>
              </span>
              <span className='theme-specimen__nav-item'>
                <Compass size={12} />
                <span>Explorar</span>
              </span>
              <span className='theme-specimen__nav-item'>
                <Users size={12} />
                <span>Comunidades</span>
              </span>
              <span className='theme-specimen__nav-item'>
                <Bell size={12} />
                <span>Alertas</span>
              </span>
            </div>
            <button
              type='button'
              className='theme-specimen__cta'
              onClick={() => onApply(accent.id, mode)}
            >
              <PenSquare size={11} />
              <span>Publicar</span>
            </button>
          </div>
        </aside>

        <div className='theme-specimen__canvas'>
          <div className='theme-specimen__topbar'>
            <span className='theme-specimen__search'>
              <Search size={11} />
              <span>Buscar en LOOP...</span>
            </span>
          </div>

          <div className='theme-specimen__grid'>
            <div className='theme-specimen__post'>
              <div className='theme-specimen__post-head'>
                <span className='theme-specimen__avatar'>EL</span>
                <div className='theme-specimen__author'>
                  <strong>Elizabeth</strong>
                  <span>@elizabeth · Ahora</span>
                </div>
              </div>
              <p className='theme-specimen__post-text'>
                Superficie cristalina con iluminación ambiental {accent.label}.
              </p>
              <div className='theme-specimen__post-actions'>
                <span className='theme-specimen__pill theme-specimen__pill--liked'>
                  <Heart size={11} fill='currentColor' />
                  <span>128</span>
                </span>
                <span className='theme-specimen__pill'>
                  <MessageCircle size={11} />
                  <span>24</span>
                </span>
                <span className='theme-specimen__pill'>
                  <Repeat2 size={11} />
                  <span>8</span>
                </span>
                <span className='theme-specimen__pill theme-specimen__pill--bookmark'>
                  <Bookmark size={11} fill='currentColor' />
                </span>
              </div>
            </div>

            <div className='theme-specimen__sidecard'>
              <span className='theme-specimen__sidecard-title'>Sugerencias</span>
              <div className='theme-specimen__suggest-row'>
                <span className='theme-specimen__suggest-name'>Rosita</span>
                <span className='theme-specimen__follow-btn'>Seguir</span>
              </div>
              <div className='theme-specimen__suggest-row'>
                <span className='theme-specimen__suggest-name'>Matias</span>
                <span className='theme-specimen__follow-btn'>Seguir</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  )
}

export default function ThemePreviewScreen() {
  const {
    themePreference,
    resolvedTheme,
    accentTheme,
    accentThemes,
    setThemePreference,
    setAccentTheme
  } = useTheme()
  const [filterMode, setFilterMode] = useState('both')

  function handleApply(nextAccent, nextMode) {
    setAccentTheme(nextAccent)
    setThemePreference(nextMode)
  }

  return (
    <div className='theme-preview-page'>
      <AmbientCrystalBackdrop />

      <div className='theme-preview-page__inner'>
        <header className='theme-preview-header'>
          <div className='theme-preview-header__top'>
            <Link to='/settings' className='theme-preview-header__back'>
              <ArrowLeft size={16} />
              <span>Volver a Configuración</span>
            </Link>
            <span className='theme-preview-header__dev-badge'>
              <Sparkles size={13} />
              <span>SOLO ENTORNO LOCAL (DEV)</span>
            </span>
          </div>

          <h1 className='theme-preview-header__title'>
            Crystal UI · Comparador de 6 Temas Cromáticos
          </h1>
          <p className='theme-preview-header__subtitle'>
            Cada tarjeta utiliza los tokens reales de LOOP (<code>themes.css</code> +{' '}
            <code>AmbientCrystalBackdrop</code>). Hacé clic en <strong>Aplicar</strong> en
            cualquier variante para probarla en vivo en toda la interfaz.
          </p>

          <div className='theme-preview-controls'>
            <div className='theme-preview-tabs' role='tablist' aria-label='Filtrar vista'>
              <button
                type='button'
                role='tab'
                aria-selected={filterMode === 'both'}
                className={`theme-preview-tab${filterMode === 'both' ? ' theme-preview-tab--active' : ''}`}
                onClick={() => setFilterMode('both')}
              >
                Claro + Oscuro (12)
              </button>
              <button
                type='button'
                role='tab'
                aria-selected={filterMode === 'light'}
                className={`theme-preview-tab${filterMode === 'light' ? ' theme-preview-tab--active' : ''}`}
                onClick={() => setFilterMode('light')}
              >
                Solo Claro (6)
              </button>
              <button
                type='button'
                role='tab'
                aria-selected={filterMode === 'dark'}
                className={`theme-preview-tab${filterMode === 'dark' ? ' theme-preview-tab--active' : ''}`}
                onClick={() => setFilterMode('dark')}
              >
                Solo Oscuro (6)
              </button>
            </div>

            <div className='theme-preview-current'>
              <span>Tema global actual:</span>
              <strong>
                {accentThemes.find((a) => a.id === accentTheme)?.label || accentTheme} ·{' '}
                {resolvedTheme === 'light' ? 'Claro' : 'Oscuro'}
                {themePreference === 'auto' ? ' (Auto)' : ''}
              </strong>
            </div>
          </div>
        </header>

        {(filterMode === 'both' || filterMode === 'light') && (
          <section className='theme-preview-section' aria-label='Variantes en modo claro'>
            <h2 className='theme-preview-section__title'>
              <Sun size={18} />
              <span>Modo Claro — 6 identidades ambientales</span>
            </h2>
            <div className='theme-preview-grid'>
              {accentThemes.map((accent) => (
                <ThemeSpecimenCard
                  key={`${accent.id}-light`}
                  accent={accent}
                  mode='light'
                  isActiveGlobal={accentTheme === accent.id && resolvedTheme === 'light'}
                  onApply={handleApply}
                />
              ))}
            </div>
          </section>
        )}

        {(filterMode === 'both' || filterMode === 'dark') && (
          <section className='theme-preview-section' aria-label='Variantes en modo oscuro'>
            <h2 className='theme-preview-section__title'>
              <Moon size={18} />
              <span>Modo Oscuro — 6 identidades ambientales</span>
            </h2>
            <div className='theme-preview-grid'>
              {accentThemes.map((accent) => (
                <ThemeSpecimenCard
                  key={`${accent.id}-dark`}
                  accent={accent}
                  mode='dark'
                  isActiveGlobal={accentTheme === accent.id && resolvedTheme === 'dark'}
                  onApply={handleApply}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
