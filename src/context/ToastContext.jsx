import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { onCacheClear } from '../utils/memoryCache'
import './ToastViewport.css'

const ToastContext = createContext(null)
const DEFAULT_TOAST_MS = 3200
const MAX_VISIBLE_TOASTS = 3

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const timersRef = useRef(new Map())
  const seqRef = useRef(0)

  const dismissToast = useCallback((id) => {
    const timer = timersRef.current.get(id)
    if (timer) {
      clearTimeout(timer)
      timersRef.current.delete(id)
    }
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const showToast = useCallback(
    ({
      message,
      variant = 'info',
      durationMs = DEFAULT_TOAST_MS,
      actionLabel = null,
      onAction = null
    }) => {
      if (!message) return null
      const id = `toast-${++seqRef.current}`
      const entry = { id, message, variant, actionLabel, onAction }

      setToasts((prev) => [...prev.slice(-(MAX_VISIBLE_TOASTS - 1)), entry])

      if (durationMs > 0) {
        const timer = setTimeout(() => {
          timersRef.current.delete(id)
          setToasts((prev) => prev.filter((t) => t.id !== id))
        }, durationMs)
        timersRef.current.set(id, timer)
      }

      return id
    },
    []
  )

  const clearAllToasts = useCallback(() => {
    for (const timer of timersRef.current.values()) {
      clearTimeout(timer)
    }
    timersRef.current.clear()
    setToasts([])
  }, [])

  useEffect(() => {
    const unsubscribe = onCacheClear(clearAllToasts)
    return () => {
      unsubscribe()
      clearAllToasts()
    }
  }, [clearAllToasts])

  const value = useMemo(() => ({ showToast, dismissToast }), [showToast, dismissToast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toasts.length > 0 && (
        <div className='loop-toast-viewport' role='region' aria-label='Notificaciones de estado'>
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`loop-toast loop-toast--${toast.variant}`}
              role={toast.variant === 'error' ? 'alert' : 'status'}
              aria-live={toast.variant === 'error' ? 'assertive' : 'polite'}
            >
              <span className='loop-toast__message'>{toast.message}</span>
              {toast.actionLabel && typeof toast.onAction === 'function' && (
                <button
                  type='button'
                  className='loop-toast__action'
                  onClick={() => {
                    dismissToast(toast.id)
                    toast.onAction()
                  }}
                >
                  {toast.actionLabel}
                </button>
              )}
              <button
                type='button'
                className='loop-toast__close'
                onClick={() => dismissToast(toast.id)}
                aria-label='Cerrar aviso'
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  return (
    useContext(ToastContext) || {
      showToast: () => null,
      dismissToast: () => {}
    }
  )
}
