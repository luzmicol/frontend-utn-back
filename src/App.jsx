import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import AppLayout from './Components/Layout/AppLayout'
import AuthMiddleware from './Middleware/AuthMiddleware'
import ErrorBoundary from './Components/UI/ErrorBoundary'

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
