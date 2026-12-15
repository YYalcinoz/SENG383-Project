import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiFetch, clearToken, getToken, setToken, setUnauthorizedHandler } from '../api.js'
import { clearDrafts } from '../utils/drafts.js'
import { AuthContext } from './context.js'

// status: 'loading' (there is a token, waiting for /me) | 'authenticated' | 'anonymous'
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState(() => (getToken() ? 'loading' : 'anonymous'))

  useEffect(() => {
    let cancelled = false

    // If apiFetch sees a 401 on any request, it removes the token and calls this
    setUnauthorizedHandler(() => {
      setUser(null)
      setStatus('anonymous')
    })

    // After a page reload, restore the user from the token (the role only comes from the backend)
    if (getToken()) {
      apiFetch('/api/auth/me')
        .then((data) => {
          if (cancelled) return
          setUser(data.user)
          setStatus('authenticated')
        })
        .catch(() => {
          // On 401 apiFetch has already removed the token; on a network error the token stays and the user
          // goes to the login page
          if (cancelled) return
          setUser(null)
          setStatus('anonymous')
        })
    }

    return () => {
      cancelled = true
      setUnauthorizedHandler(null)
    }
  }, [])

  const login = useCallback(async (email, password) => {
    // A wrong password returns 401; this is not an "ended session", so it is thrown as an error
    const data = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email, password },
      expectUnauthorized: true,
    })
    setToken(data.token)
    // Unsaved entries of another user who used this tab are removed; this user's own drafts
    // stay, since the login may follow an expired session
    clearDrafts(data.user.id)
    setUser(data.user)
    setStatus('authenticated')
    return data.user
  }, [])

  const logout = useCallback(() => {
    clearToken()
    // Logging out on purpose: nothing the user wrote stays in this tab
    clearDrafts()
    setUser(null)
    setStatus('anonymous')
  }, [])

  const value = useMemo(() => ({ user, status, login, logout }), [user, status, login, logout])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
