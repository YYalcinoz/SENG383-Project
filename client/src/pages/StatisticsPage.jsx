import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api.js'
import { useAuth } from '../auth/useAuth.js'
import { ROLE_HOME } from '../auth/roles.js'
import Loading from '../components/Loading.jsx'
import { useChild, VALID_CHILD_ID } from '../hooks/useChild.js'
import { describeSummary, isStatistics } from '../utils/statistics.js'
import { areaLabel } from '../utils/tasks.js'
import { addDays, formatDate, isValidDate, today, weekStartOf } from '../utils/week.js'
import './StatisticsPage.css'

// One row: the name, the text "3 / 4, 75%" and (if there are tasks) a bar. The bar is decoration and
// aria-hidden; the information is also in the text, so neither colour nor the bar carries meaning alone.
function StatRow({ label, summary, area }) {
  return (
    <div className="stat-row card" data-area={area}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{describeSummary(summary)}</span>
      {summary.count > 0 && (
        <div className="stat-bar" aria-hidden="true">
          <span style={{ width: `${summary.rate}%` }} />
        </div>
      )}
    </div>
  )
}

// FR-M7-01 … FR-M7-04: the parent and linked specialists see how many of the child's tasks
// were completed in one week, overall and per development area. Access is enforced by the
// backend (requireChildAccess); this page only shows what the API returns. The shown week
// is kept in the address (?week=), so a refresh or the Back button keeps it.
export default function StatisticsPage() {
  const { childId } = useParams()
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const validId = VALID_CHILD_ID.test(childId)
  const childState = useChild(childId)
  const home = ROLE_HOME[user.role]

  // If the week in the address is invalid, it is ignored and the backend returns this week
  const weekParam = searchParams.get('week')
  const requestedWeek = isValidDate(weekParam) ? weekParam : null

  const base = `/api/children/${encodeURIComponent(childId)}/statistics/weekly`
  const path = requestedWeek ? `${base}?weekStart=${encodeURIComponent(requestedWeek)}` : base

  // { path, status: 'ready' | 'error', statistics?, message? }. path keeps which child and
  // week the result belongs to; when the week changes, the old week's numbers are never shown, not even for a
  // moment.
  const [result, setResult] = useState(null)
  // Becomes true when one of the week buttons is used; when the new week arrives, focus moves to the heading
  const weekHeading = useRef(null)
  const focusWeekHeading = useRef(false)

  useEffect(() => {
    if (!validId) return
    // If the page closes or the week changes before the answer, the answer is not written to state
    let ignore = false

    apiFetch(path)
      .then((data) => {
        // The backend answer is wrapped as { statistics: { ... } } (SDD, Weekly statistics API format)
        if (!isStatistics(data?.statistics)) throw new Error('Unexpected response from the server')
        if (!ignore) setResult({ path, status: 'ready', statistics: data.statistics })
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
  useEffect(() => {
    if (load.status === 'loading' || !focusWeekHeading.current) return
    focusWeekHeading.current = false
    weekHeading.current?.focus()
  }, [load.status, load.statistics?.weekStart])

  function goToWeek(weekStart) {
    focusWeekHeading.current = true
    setSearchParams({ week: weekStart })
  }

  // ?week= is removed; without the parameter the server returns the current week
  function goToThisWeek() {
    focusWeekHeading.current = true
    setSearchParams({})
  }

  const shownWeek = load.status === 'ready' ? load.statistics.weekStart : null
  const showingThisWeek = shownWeek !== null && shownWeek === weekStartOf(today())

  // The child's error comes first, then the statistics' (with an invalid id no request is sent at all)
  const pageError =
    childState.status === 'error' ? childState.error : load.status === 'error' ? load.message : null

  if (pageError) {
    return (
      <main className="statistics-page">
        <h1>Weekly statistics</h1>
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
    <main className="statistics-page">
      <h1>Weekly statistics</h1>
      <h2>{child.name}</h2>
      <Link to={home}>Back to home</Link>

      <section className="week" aria-label="Week">
        {load.status === 'loading' ? (
          <Loading />
        ) : (
          <>
            <div className="week-nav">
              <h3 ref={weekHeading} tabIndex={-1}>
                {formatDate(shownWeek)} – {formatDate(addDays(shownWeek, 6))}
              </h3>
              <div className="week-nav-buttons">
                <button type="button" onClick={() => goToWeek(addDays(shownWeek, -7))}>
                  ‹ Previous week
                </button>
                {/* Disabled while on this week: not hidden, so the buttons do not move */}
                <button type="button" onClick={goToThisWeek} disabled={showingThisWeek}>
                  This week
                </button>
                <button type="button" onClick={() => goToWeek(addDays(shownWeek, 7))}>
                  Next week ›
                </button>
              </div>
            </div>

            <StatRow label="All areas" summary={load.statistics.total} />

            <h3 className="stat-heading">By development area</h3>
            <ul className="stat-list" aria-label="Statistics by development area">
              {load.statistics.byArea.map((entry) => (
                <li key={entry.area}>
                  <StatRow label={areaLabel(entry.area)} summary={entry} area={entry.area} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </main>
  )
}
