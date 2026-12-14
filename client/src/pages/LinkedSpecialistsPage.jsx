import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useParams } from 'react-router-dom'
import { apiFetch } from '../api.js'
import Loading from '../components/Loading.jsx'
import { useChild, VALID_CHILD_ID } from '../hooks/useChild.js'
import { byName } from '../utils/names.js'
import { isSpecialist, SPECIALIST_TYPES } from '../utils/specialists.js'
import './LinkedSpecialistsPage.css'

const formatDate = (iso) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

// FR-M2-01 … FR-M2-05: the parent links a specialist by email and type, sees the linked
// specialists and unlinks one after a confirmation step. Access is enforced by the backend
// (only the child's own parent); this page only shows what the API returns.
//
// Each child gets a new copy of the page (key): when the parent opens another child's page,
// React would otherwise keep this one, so the form, the messages and the answer of a request
// that was still running would appear on the other child's page.
export default function LinkedSpecialistsPage() {
  const { childId } = useParams()
  return <ChildSpecialists key={childId} childId={childId} />
}

function ChildSpecialists({ childId }) {
  const validId = VALID_CHILD_ID.test(childId)
  const childState = useChild(childId)

  // The list of specialists: { base, status: 'ready' | 'error', specialists?, message? }.
  // base keeps which child the result belongs to; when the id changes, the old list is not shown.
  const [result, setResult] = useState(null)
  const [email, setEmail] = useState('')
  const [specialistType, setSpecialistType] = useState('')
  const [formError, setFormError] = useState('')
  // The result of actions on the list: success is read with role="status", an error with role="alert"
  const [notice, setNotice] = useState('')
  const [unlinkError, setUnlinkError] = useState('')
  // The running request: 'link' | 'unlink' | null. While it runs all buttons are disabled and no second
  // request is sent
  const [busy, setBusy] = useState(null)
  const [confirmingId, setConfirmingId] = useState(null)
  // So that keyboard focus is not lost when the confirmation closes: each specialist's Unlink button and the
  // list heading
  const unlinkButtons = useRef(new Map())
  const listHeading = useRef(null)

  const base = `/api/children/${encodeURIComponent(childId)}/specialists`

  useEffect(() => {
    if (!validId) return
    // If the page closes before the answer, the answer is not written to state
    let ignore = false

    apiFetch(base)
      .then((data) => {
        if (!Array.isArray(data?.specialists) || !data.specialists.every(isSpecialist)) {
          throw new Error('Unexpected response from the server')
        }
        if (!ignore) setResult({ base, status: 'ready', specialists: [...data.specialists].sort(byName) })
      })
      .catch((err) => {
        if (!ignore) setResult({ base, status: 'error', message: err.message })
      })

    return () => {
      ignore = true
    }
  }, [base, validId])

  async function handleLink(event) {
    event.preventDefault()
    if (busy) return // a double click must not send a second request
    setNotice('')
    setUnlinkError('')

    if (!email.trim()) return setFormError('Email is required')
    if (!SPECIALIST_TYPES.includes(specialistType)) return setFormError('Choose a specialist type')

    setFormError('')
    setBusy('link')
    try {
      const data = await apiFetch(base, {
        method: 'POST',
        body: { email: email.trim(), specialistType },
      })
      const specialist = data?.specialist
      if (!isSpecialist(specialist)) throw new Error('Unexpected response from the server')
      setResult((prev) => ({ ...prev, specialists: [...prev.specialists, specialist].sort(byName) }))
      setEmail('')
      setSpecialistType('')
      setNotice(`${specialist.name} is now linked as ${specialist.specialistType}.`)
    } catch (err) {
      // The backend message is shown as it is (e.g. "No registered specialist with this email")
      setFormError(err.message)
    } finally {
      setBusy(null)
    }
  }

  async function handleUnlink(specialist) {
    if (busy) return
    setBusy('unlink')
    setNotice('')
    setUnlinkError('')
    setFormError('')
    try {
      await apiFetch(`${base}/${encodeURIComponent(specialist.id)}`, { method: 'DELETE' })
      setNotice(`${specialist.name} is no longer linked.`)
      removeFromList(specialist.id)
    } catch (err) {
      // 404: the link was already removed (e.g. in another tab), so it is removed from the list too
      if (err.status === 404) removeFromList(specialist.id)
      setUnlinkError(err.message)
    } finally {
      flushSync(() => {
        setConfirmingId(null)
        setBusy(null)
      })
      returnFocus(specialist.id)
    }
  }

  function cancelUnlink(id) {
    flushSync(() => setConfirmingId(null))
    returnFocus(id)
  }

  // When the confirmation closes, focus must not fall to the top of the page: it returns to the
  // specialist's Unlink button if they are still in the list, otherwise to the list heading.
  // flushSync finishes the render first, so focus is not given before the button is on the screen.
  function returnFocus(id) {
    ;(unlinkButtons.current.get(id) ?? listHeading.current)?.focus()
  }

  function removeFromList(id) {
    setResult((prev) => ({ ...prev, specialists: prev.specialists.filter((s) => s.id !== id) }))
  }

  const load = result?.base === base ? result : { status: 'loading' }

  // The child's error comes first, then the list's (with an invalid id no list request is sent at all)
  const pageError =
    childState.status === 'error' ? childState.error : load.status === 'error' ? load.message : null

  if (pageError) {
    return (
      <main className="specialists-page">
        <h1>Linked specialists</h1>
        <p role="alert" className="form-error">
          {pageError}
        </p>
        <Link to="/parent">Back to home</Link>
      </main>
    )
  }

  if (childState.status === 'loading' || load.status === 'loading') return <Loading />

  const { child } = childState
  const { specialists } = load

  return (
    <main className="specialists-page">
      <h1>Linked specialists</h1>
      <h2>{child.name}</h2>
      <Link to="/parent">Back to home</Link>

      <p role="status" className="notice">
        {notice}
      </p>
      {unlinkError && (
        <p role="alert" className="form-error">
          {unlinkError}
        </p>
      )}

      <section aria-labelledby="linked-title">
        <h3 id="linked-title" ref={listHeading} tabIndex={-1}>
          Specialists
        </h3>
        {specialists.length === 0 ? (
          <p>No specialists are linked to {child.name} yet.</p>
        ) : (
          <ul className="specialist-list">
            {specialists.map((s) => (
              <li key={s.id}>
                <span>
                  <strong>{s.name}</strong> ({s.specialistType})
                  <small> · linked {formatDate(s.linkedAt)}</small>
                </span>
                {confirmingId === s.id ? (
                  <span className="confirm" role="group" aria-label={`Confirm unlinking ${s.name}`}>
                    Unlink {s.name} from {child.name}?{' '}
                    <button type="button" onClick={() => handleUnlink(s)} disabled={Boolean(busy)}>
                      Yes, unlink
                    </button>{' '}
                    {/* Focus goes to the safe choice: pressing Enter by mistake does not remove the link */}
                    <button
                      type="button"
                      onClick={() => cancelUnlink(s.id)}
                      disabled={Boolean(busy)}
                      autoFocus
                    >
                      Cancel
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    ref={(el) => {
                      if (el) unlinkButtons.current.set(s.id, el)
                      else unlinkButtons.current.delete(s.id)
                    }}
                    onClick={() => setConfirmingId(s.id)}
                    disabled={Boolean(busy)}
                    aria-label={`Unlink ${s.name}`}
                  >
                    Unlink
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="link-title">
        <h3 id="link-title">Link a specialist</h3>
        {/* noValidate: we check the fields ourselves, so the message always appears in one place */}
        <form className="link-form" onSubmit={handleLink} noValidate>
          <div className="form-field">
            <label htmlFor="link-email">Specialist email</label>
            <input
              id="link-email"
              type="email"
              autoComplete="off"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <div className="form-field">
            <label htmlFor="link-type">Specialist type</label>
            <select id="link-type" value={specialistType} onChange={(event) => setSpecialistType(event.target.value)}>
              <option value="">Choose a type</option>
              {SPECIALIST_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>
          {formError && (
            <p role="alert" className="form-error">
              {formError}
            </p>
          )}
          <button type="submit" disabled={Boolean(busy)}>
            {busy === 'link' ? 'Linking…' : 'Link specialist'}
          </button>
        </form>
      </section>
    </main>
  )
}
