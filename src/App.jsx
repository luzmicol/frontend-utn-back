import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import LoginScreen from './screens/LoginScreen/LoginScreen'
import RegisterScreen from './screens/RegisterScreen/RegisterScreen'
import ForgotPasswordScreen from './screens/ForgotPasswordScreen/ForgotPasswordScreen'
import ResetPasswordScreen from './screens/ResetPasswordScreen/ResetPasswordScreen'
import VerifyEmailScreen from './screens/VerifyEmailScreen/VerifyEmailScreen'
import ResendEmailVerificationScreen from './screens/ResendEmailVerificationScreen/ResendEmailVerificationScreen'
import FeedScreen from './screens/FeedScreen/FeedScreen'
import AppLayout from './Components/Layout/AppLayout'
import AuthMiddleware from './Middleware/AuthMiddleware'
import ErrorBoundary from './Components/UI/ErrorBoundary'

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
      <Route path='/legal/terms' element={<Suspense fallback={<RouteFallback />}><LegalScreen docType='terms' /></Suspense>} />
      <Route path='/legal/privacy' element={<Suspense fallback={<RouteFallback />}><LegalScreen docType='privacy' /></Suspense>} />
      <Route path='/legal/guidelines' element={<Suspense fallback={<RouteFallback />}><LegalScreen docType='guidelines' /></Suspense>} />
      <Route
        path='*'
        element={
          <Suspense fallback={<RouteFallback />}>
            <NotFoundScreen />
          </Suspense>
        }
      />
      </Routes>
    </ErrorBoundary>
  )
}

export default App
