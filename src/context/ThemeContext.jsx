import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

const THEME_STORAGE_KEY = 'loop_theme_preference'
const ACCENT_STORAGE_KEY = 'loop_accent_theme'
const VALID_THEMES = ['auto', 'light', 'dark']

// eslint-disable-next-line react-refresh/only-export-components
export const ACCENT_THEMES = [
  {
    id: 'violet',
    label: 'Violet',
    description: 'Violeta y lavanda original de LOOP.'
  },
  {
    id: 'amber',
    label: 'Amber',
    description: 'Reflejos cálidos en ámbar y cobre.'
  },
  {
    id: 'ice',
    label: 'Ice',
    description: 'Iluminación cristalina celeste y azul hielo.'
  },
  {
    id: 'ruby',
    label: 'Ruby',
    description: 'Acentos suaves en coral y cereza.'
  },
  {
    id: 'emerald',
    label: 'Emerald',
    description: 'Tonalidad mineral verde y esmeralda.'
  },
  {
    id: 'silver',
    label: 'Silver',
    description: 'Neutros plateados y vidrio puro.'
  }
]

const VALID_ACCENTS = ACCENT_THEMES.map((item) => item.id)

const ThemeContext = createContext(null)

function getStoredPreference() {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY)
    return VALID_THEMES.includes(raw) ? raw : 'auto'
  } catch {
    return 'auto'
  }
}

function getStoredAccent() {
  try {
    const raw = localStorage.getItem(ACCENT_STORAGE_KEY)
    return VALID_ACCENTS.includes(raw) ? raw : 'violet'
  } catch {
    return 'violet'
  }
}

function getSystemTheme() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'dark'
  }
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

function applyThemeToDocument(resolvedTheme, accentTheme) {
  const root = document.documentElement
  root.setAttribute('data-theme', resolvedTheme)
  root.setAttribute('data-accent', accentTheme)
  root.style.colorScheme = resolvedTheme
}

export function ThemeProvider({ children }) {
  const [themePreference, setThemePreferenceState] = useState(() => getStoredPreference())
  const [accentTheme, setAccentThemeState] = useState(() => getStoredAccent())
  const [systemTheme, setSystemTheme] = useState(() => getSystemTheme())
  const transitionTimerRef = useRef(null)

  const resolvedTheme = themePreference === 'auto' ? systemTheme : themePreference

  const triggerAmbientTransition = useCallback(() => {
    if (typeof document === 'undefined') return
    const root = document.documentElement
    root.classList.add('theme-transitioning')
    if (transitionTimerRef.current) {
      window.clearTimeout(transitionTimerRef.current)
    }
    transitionTimerRef.current = window.setTimeout(() => {
      root.classList.remove('theme-transitioning')
      transitionTimerRef.current = null
    }, 280)
  }, [])

  useEffect(() => {
    applyThemeToDocument(resolvedTheme, accentTheme)
  }, [resolvedTheme, accentTheme])

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) {
        window.clearTimeout(transitionTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: light)')

    function handleSystemChange(event) {
      setSystemTheme(event.matches ? 'light' : 'dark')
    }

    mediaQuery.addEventListener('change', handleSystemChange)
    return () => mediaQuery.removeEventListener('change', handleSystemChange)
  }, [])

  const setThemePreference = useCallback(
    (nextTheme) => {
      if (!VALID_THEMES.includes(nextTheme)) return
      triggerAmbientTransition()
      setThemePreferenceState(nextTheme)
      try {
        localStorage.setItem(THEME_STORAGE_KEY, nextTheme)
      } catch {
        // Sin persistencia si el navegador bloquea localStorage
      }
    },
    [triggerAmbientTransition]
  )

  const setAccentTheme = useCallback(
    (nextAccent) => {
      if (!VALID_ACCENTS.includes(nextAccent)) return
      triggerAmbientTransition()
      setAccentThemeState(nextAccent)
      try {
        localStorage.setItem(ACCENT_STORAGE_KEY, nextAccent)
      } catch {
        // Sin persistencia si el navegador bloquea localStorage
      }
    },
    [triggerAmbientTransition]
  )

  const value = useMemo(
    () => ({
      themePreference,
      resolvedTheme,
      systemTheme,
      accentTheme,
      accentThemes: ACCENT_THEMES,
      setThemePreference,
      setAccentTheme
    }),
    [themePreference, resolvedTheme, systemTheme, accentTheme, setThemePreference, setAccentTheme]
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme() {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme debe usarse dentro de ThemeProvider')
  }
  return context
}
