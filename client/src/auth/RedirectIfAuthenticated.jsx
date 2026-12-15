import { Navigate, useLocation } from 'react-router-dom'
import Loading from '../components/Loading.jsx'
import { useAuth } from './useAuth.js'
import { afterLoginPath } from './loginRedirect.js'
import { ROLE_HOME } from './roles.js'

// A logged-in user does not see the login page and is sent on to the page they were going to
export default function RedirectIfAuthenticated({ children }) {
  const { user, status } = useAuth()
  const location = useLocation()

  // The login form is not shown while loading, or it would flash for a moment after a reload
  if (status === 'loading') return <Loading />

  // No redirect if the role is unknown (prevents a loop back to the login page)
  if (status === 'authenticated' && ROLE_HOME[user.role]) {
    return <Navigate to={afterLoginPath(user, location)} replace />
  }
  return children
}
