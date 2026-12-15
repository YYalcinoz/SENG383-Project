import { Navigate, useLocation } from 'react-router-dom'
import Loading from '../components/Loading.jsx'
import { useAuth } from './useAuth.js'
import { ROLE_HOME } from './roles.js'

// Usage: <ProtectedRoute roles={['parent']}>...</ProtectedRoute>
// This check is only for the user experience; the real security is in the backend (FR-M1-06).
export default function ProtectedRoute({ roles, children }) {
  const { user, status } = useAuth()
  const location = useLocation()

  // Do not redirect before the /me answer arrives, or every reload would go to the login page
  if (status === 'loading') return <Loading />

  if (status !== 'authenticated') {
    // The page the user came from goes into location.state, not into the URL
    const from = { pathname: location.pathname, search: location.search, hash: location.hash }
    return <Navigate to="/login" replace state={{ from }} />
  }

  // Wrong role: do not render the page, send the user to their own home page (FR-M1-05)
  if (roles && !roles.includes(user.role)) {
    return <Navigate to={ROLE_HOME[user.role] ?? '/login'} replace />
  }

  return children
}
