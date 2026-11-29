import { useState } from 'react'
import { Outlet, Navigate } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { getAuthToken } from '../services/apiClient'
import Alert from '../Components/Alert/Alert'
import '../screens/LoginScreen/LoginScreen.css'

export default function AuthMiddleware() {
  const { user, loading, sessionError, refreshUser } = useAuth()
  const { resolvedTheme } = useTheme()
  const [retrying, setRetrying] = useState(false)
  const logoSrc = resolvedTheme === 'light' ? '/loop-wordmark-dark.png' : '/loop-wordmark.png'

  if (loading) {
    return (
      <div className='login-intro' role='status' aria-label='Cargando LOOP'>
        <div className='login-intro__mark'>
          <div className='login-intro__glow' />
          <svg
            className='login-intro__svg'
            viewBox='0 0 301 138'
            xmlns='http://www.w3.org/2000/svg'
            aria-hidden='true'
          >
            <defs>
              <mask id='loop-auth-trace-mask'>
                <path
                  className='login-intro__mask-path login-intro__mask-path--loop'
                  d='M 78 24 C 36 24, 18 46, 18 69 C 18 92, 36 114, 78 114 C 120 114, 141 69, 150.5 69 C 160 69, 181 24, 223 24 C 265 24, 283 46, 283 69 C 283 92, 265 114, 223 114 C 181 114, 160 69, 150.5 69 C 141 69, 120 24, 78 24 Z'
                />
              </mask>
            </defs>
            <image
              href='/loop-primary-logo.png'
              width='301'
              height='138'
              className='login-intro__img-ghost'
            />
            <image
              href='/loop-primary-logo.png'
              width='301'
              height='138'
              mask='url(#loop-auth-trace-mask)'
              className='login-intro__img'
            />
          </svg>
        </div>
      </div>
    )
  }

  if (user) {
    return <Outlet />
  }

  if (getAuthToken() && sessionError) {
    async function handleRetry() {
      setRetrying(true)
      await refreshUser({ retryOnFailure: false })
      setRetrying(false)
    }

    return (
      <main className='auth-layout'>
        <div className='auth-content'>
          <div className='auth-content__brand'>
            <img
              src={logoSrc}
              alt='LOOP'
              className='auth-content__brand-img'
            />
          </div>
          <h1 className='auth-content__title'>Problema de conexión</h1>
          <Alert variant='error'>{sessionError}</Alert>
          <button
            type='button'
            className='form__button'
            onClick={handleRetry}
            disabled={retrying}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
          >
            <RefreshCw size={16} />
            <span>{retrying ? 'Reintentando...' : 'Reintentar'}</span>
          </button>
        </div>
      </main>
    )
  }

  return <Navigate to={'/login'} replace />
}
