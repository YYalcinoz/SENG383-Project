import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api.js'
import { useAuth } from '../auth/useAuth.js'
import { ROLE_HOME } from '../auth/roles.js'
import Loading from '../components/Loading.jsx'
import WeekDays from '../components/WeekDays.jsx'
import { useChild, VALID_CHILD_ID } from '../hooks/useChild.js'
import { byDateAndTime, EVENT_TYPES, isEvent, isScheduleResponse } from '../utils/events.js'
import { addDays, formatDate, isValidDate, today, weekStartOf } from '../utils/week.js'
import './SchedulePage.css'

const EMPTY_FORM = { title: '', eventDate: '', startTime: '', endTime: '', eventType: '' }

// FR-M3-01 … FR-M3-03: the parent and linked specialists see the child's events for one
// week and add new events. Access is enforced by the backend (requireChildAccess); this
// page only shows what the API returns. The shown week is kept in the address (?week=),
// so a refresh or the Back button keeps it.
// Each child gets its own copy of the page (key): going to another child's schedule with the
// browser's Back or Forward button keeps the same route, and without the key the form, its
// messages and an answer still on its way would be carried to the other child's page.
export default function SchedulePage() {
  const { childId } = useParams()
  return <ChildSchedule key={childId} childId={childId} />
}

function ChildSchedule({ childId }) {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const validId = VALID_CHILD_ID.test(childId)
  const childState = useChild(childId)
  const home = ROLE_HOME[user.role]

  // If the week in the address is invalid, it is ignored and the backend returns this week
  const weekParam = searchParams.get('week')
  const requestedWeek = isValidDate(weekParam) ? weekParam : null

  const base = `/api/children/${encodeURIComponent(childId)}/schedule`
  const path = requestedWeek ? `${base}?weekStart=${encodeURIComponent(requestedWeek)}` : base

  // The week's events: { path, status: 'ready' | 'error', weekStart?, events?, message? }.
  // path keeps which child and week the result belongs to; when the week changes, the old
  // week's events are never shown, not even for a moment.
  const [result, setResult] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  // While the request runs the button is disabled and no second request is sent
  const [busy, setBusy] = useState(false)
  // Becomes true when one of the week buttons is used; when the new week arrives, focus moves to the heading
  const weekHeading = useRef(null)
  const focusWeekHeading = useRef(false)

  useEffect(() => {
    if (!validId) return
    // If the page closes or the week changes before the answer, the answer is not written to state
    let ignore = false

    apiFetch(path)
      .then((data) => {
        if (!isScheduleResponse(data)) {
          throw new Error('Unexpected response from the server')
        }
        if (!ignore) {
          setResult({ path, status: 'ready', weekStart: data.weekStart, events: [...data.events].sort(byDateAndTime) })
        }
      })
      .catch((err) => {
        if (!ignore) setResult({ path, status: 'error', message: err.message })
      })

    return () => {
      ignore = true
    }
  }, [path, validId])

  const load = result?.path === path ? result : { status: 'loading' }

  // While a week loads, the buttons leave the screen and keyboard focus falls to the top of the page.
  // When the new week arrives, focus moves to the week heading and a screen reader reads the new dates.
  // When an event is added to another week, focus stays in the form (no flag is set there).
  useEffect(() => {
    if (load.status === 'loading' || !focusWeekHeading.current) return
    focusWeekHeading.current = false
    weekHeading.current?.focus()
  }, [load.status, load.weekStart])

  function goToWeek(weekStart) {
    focusWeekHeading.current = true
    setNotice('')
    setSearchParams({ week: weekStart })
  }

  // ?week= is removed; without the parameter the server returns the current week
  function goToThisWeek() {
    focusWeekHeading.current = true
    setNotice('')
    setSearchParams({})
  }

  const todayDate = today()
  const showingThisWeek = load.status === 'ready' && load.weekStart === weekStartOf(todayDate)

  const setField = (name) => (event) => setForm((prev) => ({ ...prev, [name]: event.target.value }))

  async function handleAdd(event) {
    event.preventDefault()
    if (busy) return // a double click must not send a second request
    setNotice('')

    // Missing fields are shown without sending a request (FR-M3-02); format errors come from the backend
    if (!form.title.trim()) return setFormError('Title is required')
    if (!form.eventDate) return setFormError('Date is required')
    if (!form.startTime) return setFormError('Start time is required')
    if (!EVENT_TYPES.includes(form.eventType)) return setFormError('Choose an event type')

    setFormError('')
    setBusy(true)
    try {
      const data = await apiFetch(base, {
        method: 'POST',
        body: {
          title: form.title.trim(),
          eventDate: form.eventDate,
          startTime: form.startTime,
          endTime: form.endTime || null,
          eventType: form.eventType,
        },
      })
      // A broken answer is shown as a form error; the form and the list do not change
      const created = data?.event
      if (!isEvent(created)) throw new Error('Unexpected response from the server')
      setForm(EMPTY_FORM)
      setNotice(`${created.title} was added on ${formatDate(created.eventDate)} at ${created.startTime}.`)

      const createdWeek = weekStartOf(created.eventDate)
      if (load.status === 'ready' && createdWeek === load.weekStart) {
        setResult((prev) => ({ ...prev, events: [...prev.events, created].sort(byDateAndTime) }))
      } else {
        // Added to another week: the page moves to that week, so the new event is visible at once
        setSearchParams({ week: createdWeek })
      }
    } catch (err) {
      // The backend message is shown as it is (e.g. "End time must be after the start time")
      setFormError(err.message)
    } finally {
      setBusy(false)
    }
  }

  // The child's error comes first, then the week's (with an invalid id no request is sent at all)
  const pageError =
    childState.status === 'error' ? childState.error : load.status === 'error' ? load.message : null

  if (pageError) {
    return (
      <main className="schedule-page">
        <h1>Weekly schedule</h1>
        <p role="alert" className="form-error">
          {pageError}
        </p>
        <Link to={home}>Back to home</Link>
      </main>
    )
  }

  if (childState.status === 'loading') return <Loading />

  const { child } = childState

  return (
    <main className="schedule-page">
      <h1>Weekly schedule</h1>
      <h2>{child.name}</h2>
      <Link to={home}>Back to home</Link>

      <p role="status" className="notice">
        {notice}
      </p>

      <section className="week" aria-label="Week">
        {load.status === 'loading' ? (
          <Loading />
        ) : (
          <>
            <div className="week-nav">
              <h3 ref={weekHeading} tabIndex={-1}>
                {formatDate(load.weekStart)} – {formatDate(addDays(load.weekStart, 6))}
              </h3>
              <div className="week-nav-buttons">
                <button type="button" onClick={() => goToWeek(addDays(load.weekStart, -7))}>
                  ‹ Previous week
                </button>
                {/* Disabled while on this week: not hidden, so the buttons do not move */}
                <button type="button" onClick={goToThisWeek} disabled={showingThisWeek}>
                  This week
                </button>
                <button type="button" onClick={() => goToWeek(addDays(load.weekStart, 7))}>
                  Next week ›
                </button>
              </div>
            </div>

            <WeekDays weekStart={load.weekStart} events={load.events} today={todayDate} />
          </>
        )}
      </section>

      <section className="card" aria-labelledby="add-title">
        <h3 id="add-title">Add an event</h3>
        {/* noValidate: we check the fields ourselves, so the message always appears in one place */}
        <form className="event-form" onSubmit={handleAdd} noValidate>
          <div className="form-field">
            <label htmlFor="event-title">Title</label>
            <input id="event-title" type="text" maxLength={200} value={form.title} onChange={setField('title')} />
          </div>
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="event-date">Date</label>
              <input id="event-date" type="date" value={form.eventDate} onChange={setField('eventDate')} />
            </div>
            <div className="form-field">
              <label htmlFor="event-start">Start time</label>
              <input id="event-start" type="time" value={form.startTime} onChange={setField('startTime')} />
            </div>
            <div className="form-field">
              <label htmlFor="event-end">End time (optional)</label>
              <input id="event-end" type="time" value={form.endTime} onChange={setField('endTime')} />
            </div>
          </div>
          <div className="form-field">
            <label htmlFor="event-type">Event type</label>
            <select id="event-type" value={form.eventType} onChange={setField('eventType')}>
              <option value="">Choose a type</option>
              {EVENT_TYPES.map((type) => (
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
          <button type="submit" disabled={busy}>
            {busy ? 'Adding…' : 'Add event'}
          </button>
        </form>
      </section>
    </main>
  )
}
