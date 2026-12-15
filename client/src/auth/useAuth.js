import { useContext } from 'react'
import { AuthContext } from './context.js'

// Returns { user, status, login, logout }; throws if used outside AuthProvider
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
