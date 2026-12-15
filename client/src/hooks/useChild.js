import { useEffect, useState } from 'react'
import { apiFetch } from '../api.js'

// The id format the backend accepts (a positive whole number). If anything else is written in
// the URL, no request is sent to the API.
export const VALID_CHILD_ID = /^[1-9]\d{0,9}$/

// Finds the child in the URL for a module page's heading:
//   const { status, child, error } = useChild(childId)
// status: 'loading' | 'ready' | 'error'. When ready, child = { id, name, specialistType? }.
//
// The child is found in the list of children the user may see (GET /api/children); if it is
// not in the list, "Child not found" is returned. This is only for the interface: the module's
// own endpoint is still protected by requireChildAccess, and that is the real check.
//
// Only for parent and specialist pages: GET /api/children returns 403 for a child.
// The child's own pages use user.id from useAuth() as childId.
export function useChild(childId) {
  const validId = VALID_CHILD_ID.test(childId ?? '')
  // The result keeps the childId it belongs to; when the id changes, the old child is never shown, not even
  // for a moment
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (!validId) return
    // If the page closes or the id changes before the answer, the answer is not written to state
    let ignore = false

    apiFetch('/api/children')
      .then((data) => {
        if (!Array.isArray(data?.children)) throw new Error('Unexpected response from the server')
        const child = data.children.find((c) => String(c.id) === childId)
        if (!child) throw new Error('Child not found')
        if (!ignore) setResult({ childId, status: 'ready', child })
      })
      .catch((err) => {
        if (!ignore) setResult({ childId, status: 'error', error: err.message })
      })

    return () => {
      ignore = true
    }
  }, [childId, validId])

  if (!validId) return { status: 'error', child: null, error: 'Child not found' }
  if (!result || result.childId !== childId) return { status: 'loading', child: null, error: null }
  return { status: result.status, child: result.child ?? null, error: result.error ?? null }
}
