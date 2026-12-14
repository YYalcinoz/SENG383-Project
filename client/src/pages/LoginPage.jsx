import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ApiError } from '../api.js'
import { afterLoginPath } from '../auth/loginRedirect.js'
import { useAuth } from '../auth/useAuth.js'
import './LoginPage.css'

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return // a double click must not send a second request

    if (!email.trim() || !password) {
      setError('Email and password are required')
      return
    }

    setError('')
    setSubmitting(true)
    try {
      const user = await login(email.trim(), password)
      setPassword('') // the password must not stay in state after a successful login either
      navigate(afterLoginPath(user, location), { replace: true })
    } catch (err) {
      // The backend message is shown as it is (e.g. "Invalid email or password")
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.')
      setPassword('') // the email stays, the password is cleared
      setSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <h1>Log in</h1>
      {/* noValidate: we check for empty fields ourselves, so the message always appears in one place */}
      <form className="login-form" onSubmit={handleSubmit} noValidate>
        <div className="login-field">
          <label htmlFor="login-email">Email</label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <div className="login-field">
          <label htmlFor="login-password">Password</label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        {error && (
          <p role="alert" className="login-error">
            {error}
          </p>
        )}
        <button type="submit" disabled={submitting}>
          {submitting ? 'Logging in…' : 'Log in'}
        </button>
      </form>
    </main>
  )
}
