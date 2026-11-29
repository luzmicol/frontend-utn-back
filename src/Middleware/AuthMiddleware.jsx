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
            viewBox='0 0 100 50'
            xmlns='http://www.w3.org/2000/svg'
            aria-hidden='true'
          >
            <defs>
              <linearGradient id='loop-intro-gradient' x1='0%' y1='0%' x2='100%' y2='100%'>
                <stop offset='0%' stopColor='#a78bfa' />
                <stop offset='50%' stopColor='#8b5cf6' />
                <stop offset='100%' stopColor='#7c3aed' />
              </linearGradient>
            </defs>
            <path
              className='login-intro__path'
              d='M 27 11 C 15 11, 8 18, 8 25 C 8 32, 15 39, 27 39 C 39 39, 46 25, 50 25 C 54 25, 61 11, 73 11 C 85 11, 92 18, 92 25 C 92 32, 85 39, 73 39 C 61 39, 54 25, 50 25 C 46 25, 39 11, 27 11 Z'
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
