import { lazy, Suspense, useEffect, useState } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import AppLayout from './Components/Layout/AppLayout'
import AuthMiddleware from './Middleware/AuthMiddleware'
import ErrorBoundary from './Components/UI/ErrorBoundary'

const ROUTE_TITLES = [
  { match: (p) => p === '/', title: 'Inicio · LOOP' },
  { match: (p) => p.startsWith('/posts/'), title: 'Publicación · LOOP' },
  { match: (p) => p.startsWith('/explore'), title: 'Explorar · LOOP' },
  { match: (p) => p.startsWith('/communities'), title: 'Comunidades · LOOP' },
  { match: (p) => p.startsWith('/messages'), title: 'Mensajes · LOOP' },
  { match: (p) => p.startsWith('/notifications'), title: 'Notificaciones · LOOP' },
  { match: (p) => p === '/profile' || p.startsWith('/users/'), title: 'Perfil · LOOP' },
  { match: (p) => p.startsWith('/settings'), title: 'Configuración · LOOP' },
  { match: (p) => p.startsWith('/moderation'), title: 'Moderación · LOOP' },
  { match: (p) => p.startsWith('/login'), title: 'Iniciar sesión · LOOP' },
  { match: (p) => p.startsWith('/register'), title: 'Crear cuenta · LOOP' },
  { match: (p) => p.startsWith('/forgot-password') || p.startsWith('/reset-password'), title: 'Recuperar cuenta · LOOP' },
  { match: (p) => p.startsWith('/verify-email') || p.startsWith('/resend-email-verification'), title: 'Verificar correo · LOOP' },
  { match: (p) => p.startsWith('/legal/'), title: 'Información legal · LOOP' },
  { match: (p) => p.startsWith('/dev/themes'), title: 'Temas Crystal UI · LOOP' }
]

function GlobalStatusEffects() {
  const { pathname } = useLocation()
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  )

  useEffect(() => {
    const entry = ROUTE_TITLES.find((item) => item.match(pathname))
    document.title = entry ? entry.title : 'LOOP'
  }, [pathname])

  useEffect(() => {
    function handleOnline() {
      setIsOffline(false)
    }
    function handleOffline() {
      setIsOffline(true)
    }
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  if (!isOffline) return null

  return (
    <div className='loop-offline-banner' role='status' aria-live='polite'>
      <span className='loop-offline-banner__dot' aria-hidden='true' />
      <span>Sin conexión a internet. Algunas acciones no estarán disponibles.</span>
    </div>
  )
}

const LoginScreen = lazy(() => import('./screens/LoginScreen/LoginScreen'))
const RegisterScreen = lazy(() => import('./screens/RegisterScreen/RegisterScreen'))
const ForgotPasswordScreen = lazy(() => import('./screens/ForgotPasswordScreen/ForgotPasswordScreen'))
const ResetPasswordScreen = lazy(() => import('./screens/ResetPasswordScreen/ResetPasswordScreen'))
const VerifyEmailScreen = lazy(() => import('./screens/VerifyEmailScreen/VerifyEmailScreen'))
const ResendEmailVerificationScreen = lazy(() => import('./screens/ResendEmailVerificationScreen/ResendEmailVerificationScreen'))
const FeedScreen = lazy(() => import('./screens/FeedScreen/FeedScreen'))
const ExploreScreen = lazy(() => import('./screens/ExploreScreen/ExploreScreen'))
const CommunitiesScreen = lazy(() => import('./screens/CommunitiesScreen/CommunitiesScreen'))
const CommunityDetailScreen = lazy(() => import('./screens/CommunityDetailScreen/CommunityDetailScreen'))
const MessagesScreen = lazy(() => import('./screens/MessagesScreen/MessagesScreen'))
const NotificationsScreen = lazy(() => import('./screens/NotificationsScreen/NotificationsScreen'))
const ProfileScreen = lazy(() => import('./screens/ProfileScreen/ProfileScreen'))
const SettingsScreen = lazy(() => import('./screens/SettingsScreen/SettingsScreen'))
const ModerationScreen = lazy(() => import('./screens/ModerationScreen/ModerationScreen'))
const LegalScreen = lazy(() => import('./screens/LegalScreen/LegalScreen'))
const PostDetailScreen = lazy(() => import('./screens/PostDetailScreen/PostDetailScreen'))
const NotFoundScreen = lazy(() => import('./screens/NotFoundScreen/NotFoundScreen'))
const ThemePreviewScreen = import.meta.env.DEV
  ? lazy(() => import('./screens/ThemePreviewScreen/ThemePreviewScreen'))
  : null

function RouteFallback() {
  return (
    <div className='loop-empty'>
      <p className='loop-empty__text'>Cargando...</p>
    </div>
  )
}

const App = () => {
  return (
    <ErrorBoundary>
      <GlobalStatusEffects />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route element={<AuthMiddleware />}>
            <Route element={<AppLayout />}>
              <Route path='/' element={<FeedScreen />} />
              <Route path='/posts/:post_id' element={<PostDetailScreen />} />
              <Route path='/explore' element={<ExploreScreen />} />
              <Route path='/communities' element={<CommunitiesScreen />} />
              <Route path='/communities/:community_id' element={<CommunityDetailScreen />} />
              <Route path='/messages' element={<MessagesScreen />} />
              <Route path='/notifications' element={<NotificationsScreen />} />
              <Route path='/profile' element={<ProfileScreen />} />
              <Route path='/users/:user_id' element={<ProfileScreen />} />
              <Route path='/settings' element={<SettingsScreen />} />
              <Route path='/moderation' element={<ModerationScreen />} />
            </Route>
          </Route>

          <Route path='/login' element={<LoginScreen />} />
          <Route path='/register' element={<RegisterScreen />} />
          <Route path='/forgot-password' element={<ForgotPasswordScreen />} />
          <Route path='/reset-password' element={<ResetPasswordScreen />} />
          <Route path='/verify-email' element={<VerifyEmailScreen />} />
          <Route path='/resend-email-verification' element={<ResendEmailVerificationScreen />} />
          <Route path='/legal/terms' element={<LegalScreen docType='terms' />} />
          <Route path='/legal/privacy' element={<LegalScreen docType='privacy' />} />
          <Route path='/legal/guidelines' element={<LegalScreen docType='guidelines' />} />
          {import.meta.env.DEV && ThemePreviewScreen && (
            <Route path='/dev/themes' element={<ThemePreviewScreen />} />
          )}
          <Route path='*' element={<NotFoundScreen />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  )
}

export default App
