import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../api.js'
import { useAuth } from '../auth/useAuth.js'
import Loading from '../components/Loading.jsx'
import WeekDays from '../components/WeekDays.jsx'
import { byDateAndTime, isScheduleResponse } from '../utils/events.js'
import { addDays, formatDate, today } from '../utils/week.js'
import './SchedulePage.css'

// If the answer is not in the expected format, the page must not break; it is shown as an error
function checkWeek(data) {
  if (!isScheduleResponse(data)) {
    throw new Error('Unexpected response from the server')
  }
  return { weekStart: data.weekStart, events: [...data.events].sort(byDateAndTime) }
}

const weekRange = (weekStart) => `${formatDate(weekStart)} – ${formatDate(addDays(weekStart, 6))}`

// FR-M3-04, FR-M1-07: the child sees their own schedule for this week and the events
// coming up next week, read-only. The child's id comes from the logged-in user, not from
// the URL, and GET /api/children is never called (it returns 403 for a child). Access is
// still enforced by the backend (requireChildAccess).
export default function MySchedulePage() {
  const { user } = useAuth()
  const [state, setState] = useState({ status: 'loading' })

  const base = `/api/children/${encodeURIComponent(user.id)}/schedule`

  useEffect(() => {
    // If the page closes before the answer (e.g. logout), the answer is not written to state
    let ignore = false

    async function load() {
      // The server decides which week is "this week"; next week is one week after it
      const thisWeek = checkWeek(await apiFetch(base))
      const nextWeek = checkWeek(await apiFetch(`${base}?weekStart=${addDays(thisWeek.weekStart, 7)}`))
      return { thisWeek, nextWeek }
    }

    load()
      .then((weeks) => {
        if (!ignore) setState({ status: 'ready', ...weeks })
      })
      .catch((err) => {
        if (!ignore) setState({ status: 'error', message: err.message })
      })

    return () => {
      ignore = true
    }
  }, [base])

  return (
    <main className="schedule-page">
      <h1>My schedule</h1>
      <Link to="/child">Back to home</Link>

      {state.status === 'loading' && <Loading />}

      {state.status === 'error' && (
        <p role="alert" className="form-error">
          {state.message}
        </p>
      )}

      {state.status === 'ready' && (
        <>
          <section aria-labelledby="this-week-title">
            <h2 id="this-week-title">This week</h2>
            <p className="week-range">{weekRange(state.thisWeek.weekStart)}</p>
            <WeekDays
              weekStart={state.thisWeek.weekStart}
              events={state.thisWeek.events}
              dayHeading="h3"
              today={today()}
            />
          </section>

          <section aria-labelledby="next-week-title">
            <h2 id="next-week-title">Coming up next week</h2>
            <p className="week-range">{weekRange(state.nextWeek.weekStart)}</p>
            {state.nextWeek.events.length === 0 ? (
              <p>Nothing planned for next week.</p>
            ) : (
              // For next week, only the days with events are shown
              <WeekDays
                weekStart={state.nextWeek.weekStart}
                events={state.nextWeek.events}
                showEmptyDays={false}
                dayHeading="h3"
              />
            )}
          </section>
        </>
      )}
    </main>
  )
}
