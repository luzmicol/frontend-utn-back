import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import {
  applyScrollRestoration,
  getSavedScrollPosition,
  readCurrentScroll,
  recordNavigation,
  saveScrollPosition
} from '../../utils/navigationContext'

/**
 * Gestor centralizado del contexto de navegacion e historial de scroll.
 * - Desactiva el scrollRestoration automatico del navegador para evitar saltos antes del render.
 * - Registra cada entrada del historial por location.key para distinguir entradas directas de historial interno.
 * - Guarda continuamente la posicion de scroll de la entrada activa.
 * - Restaura el scroll exacto en POP (boton Atras/Adelante) y resetea a 0 en PUSH (navegacion nueva).
 */
export default function NavigationScrollManager() {
  const location = useLocation()
  const navigationType = useNavigationType()
  const activeKeyRef = useRef(location.key)
  const prevRouteRef = useRef({ key: location.key, pathname: location.pathname })

  useEffect(() => {
    if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
      const prev = window.history.scrollRestoration
      window.history.scrollRestoration = 'manual'
      return () => {
        window.history.scrollRestoration = prev
      }
    }
    return undefined
  }, [])

  // Guardar posicion de scroll mientras el usuario se desplaza en la ruta activa
  useEffect(() => {
    const key = location.key
    activeKeyRef.current = key
    if (location.pathname.startsWith('/messages')) return undefined

    let rafPending = false

    function handleScroll() {
      if (rafPending) return
      rafPending = true
      requestAnimationFrame(() => {
        rafPending = false
        if (activeKeyRef.current === key) {
          saveScrollPosition(key, readCurrentScroll())
        }
      })
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', handleScroll)
    }
  }, [location.key, location.pathname])

  // Registrar navegacion y restaurar o resetear scroll
  useLayoutEffect(() => {
    const prev = prevRouteRef.current
    const key = location.key

    // Capturar la posicion exacta de salida antes de resetear/restaurar la nueva ruta
    if (prev.key && prev.key !== key && !prev.pathname.startsWith('/messages')) {
      saveScrollPosition(prev.key, readCurrentScroll())
    }
    prevRouteRef.current = { key, pathname: location.pathname }

    recordNavigation(key, navigationType)

    // Mensajes gestiona su propio scroll interno en ConversationView
    if (location.pathname.startsWith('/messages')) {
      return undefined
    }

    if (navigationType === 'POP') {
      const saved = getSavedScrollPosition(key)
      if (saved) {
        return applyScrollRestoration(saved)
      }
      return undefined
    }

    if (navigationType === 'PUSH') {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    }

    return undefined
  }, [location.key, location.pathname, navigationType])

  return null
}
