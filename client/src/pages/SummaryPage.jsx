import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api.js'
import { useAuth } from '../auth/useAuth.js'
import { ROLE_HOME } from '../auth/roles.js'
import Loading from '../components/Loading.jsx'
import { useChild, VALID_CHILD_ID } from '../hooks/useChild.js'
import { formatGeneratedAt, isSummaryResponse, RATINGS, sourceLabel, sourcePath } from '../utils/summary.js'
import { addDays, formatDate, isValidDate, today, weekStartOf } from '../utils/week.js'
import './SummaryPage.css'

// FR-M8-01, FR-M8-05, FR-M8-06, FR-M8-09: the parent and linked specialists see the AI
// summary of one week, with links to the records it is based on, and rate it. Access is
// enforced by the backend (requireRole and requireChildAccess); the child has no route
// to this page (FR-M8-08). The shown week is kept in the address (?week=).
export default function SummaryPage() {
  const { childId } = useParams()
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const validId = VALID_CHILD_ID.test(childId)
  const childState = useChild(childId)
  const home = ROLE_HOME[user.role]
  const childBase = `${home}/children/${encodeURIComponent(childId)}`

  // The week is worked out in the browser and always sent with the request: the answer for an
  // empty week or an error has no weekStart, but the week heading and buttons must always show.
  // If the week in the address is invalid, it is ignored and this week is shown.
  const weekParam = searchParams.get('week')
  const todayDate = today()
  const weekStart = weekStartOf(isValidDate(weekParam) ? weekParam : todayDate)
  const showingThisWeek = weekStart === weekStartOf(todayDate)

  const base = `/api/children/${encodeURIComponent(childId)}/summary`
  const path = `${base}/weekly?weekStart=${weekStart}`

  // The summary: { path, status: 'ready' | 'error', data?, message? }. path keeps which child
  // and week the result belongs to; when the week changes, the old week's summary is never shown, not even
  // for a moment.
  const [result, setResult] = useState(null)
  // "Try again" increases this number, so the request for the same address is sent again
  const [attempt, setAttempt] = useState(0)
  // The rating state also keeps which address (child and week) it belongs to: when the browser's
  // Back/Forward moves to another week or child, the "Thanks" message does not move there
  const [feedbackState, setFeedback] = useState({ path, busy: false, notice: '', error: '' })
  const feedback = feedbackState.path === path ? feedbackState : { busy: false, notice: '', error: '' }
  // When one of the week buttons is used, focus moves to the week heading (as on the schedule
  // page); "This week" is disabled once this week is shown, and focus would otherwise fall to the top of the
  // page
  const weekHeading = useRef(null)
  const focusWeekHeading = useRef(false)
  // The address of the week shown now, to check when a rating answer arrives whether the user is
  // still on the same week (updated in an effect, not during render)
  const shownPath = useRef(path)
  useEffect(() => {
    shownPath.current = path
  }, [path])

  useEffect(() => {
    if (!validId) return
    // If the page closes or the week changes before the answer, the answer is not written to state
    let ignore = false

    apiFetch(path)
      .then((data) => {
        if (!isSummaryResponse(data)) throw new Error('Unexpected response from the server')
        if (!ignore) setResult({ path, status: 'ready', data })
      })
      .catch((err) => {
        if (!ignore) setResult({ path, status: 'error', message: err.message })
      })

    return () => {
      ignore = true
    }
  }, [path, validId, attempt])

  const load = result?.path === path ? result : { status: 'loading' }

  useEffect(() => {
    if (!focusWeekHeading.current) return
    focusWeekHeading.current = false
    weekHeading.current?.focus()
  }, [weekStart])

  function changeWeek(params) {
    focusWeekHeading.current = true
    setSearchParams(params)
  }

  function tryAgain() {
    setResult(null)
    setAttempt((n) => n + 1)
  }

  async function rate(rating) {
    if (feedback.busy) return // a double click must not send a second request
    // If the user moves to another week while the request runs, the answer is not shown as that
    // week's message: the rating is saved for the right week, but "Thanks" would mislead under the new week
    const ratedPath = path
    const stillShown = () => shownPath.current === ratedPath
    // If the answer arrives while the user is elsewhere, only "busy" is turned off: back on that week
    // the buttons can be used, but the message is not shown
    const notShownAnyMore = () => setFeedback((prev) => (prev.path === ratedPath ? { ...prev, busy: false } : prev))
    setFeedback({ path: ratedPath, busy: true, notice: '', error: '' })
    try {
      const data = await apiFetch(`${base}/feedback`, { method: 'POST', body: { weekStart, rating } })
      if (!stillShown()) return notShownAnyMore()
      if (data?.feedback?.rating !== rating) throw new Error('Unexpected response from the server')
      // The selected button is updated; nothing changes if the result belongs to another week
      setResult((prev) =>
        prev?.path === path && prev.status === 'ready' && prev.data.summary
          ? { ...prev, data: { ...prev.data, summary: { ...prev.data.summary, myRating: rating } } }
          : prev,
      )
      setFeedback({ path: ratedPath, busy: false, notice: 'Thanks for your feedback', error: '' })
    } catch (err) {
      if (!stillShown()) return notShownAnyMore()
      // The earlier choice is kept; the backend message is shown as it is
      setFeedback({ path: ratedPath, busy: false, notice: '', error: err.message })
    }
  }

  // If the child is not found, the whole page is an error; the summary's errors are shown in the week
  // section instead, so the week buttons keep working (e.g. another week when the AI is unavailable this
  // week)
  if (childState.status === 'error') {
    return (
      <main className="summary-page">
        <h1>AI summary</h1>
        <p role="alert" className="form-error">
          {childState.error}
        </p>
        <Link to={home}>Back to home</Link>
      </main>
    )
  }

  if (childState.status === 'loading') return <Loading />

  const { child } = childState
  const summary = load.status === 'ready' ? load.data.summary : null

  return (
    <main className="summary-page">
      <h1>AI summary</h1>
      <h2>{child.name}</h2>
      <Link to={home}>Back to home</Link>

      <section className="summary-week" aria-label="Week">
        <div className="week-nav">
          <h3 ref={weekHeading} tabIndex={-1}>
            {formatDate(weekStart)} – {formatDate(addDays(weekStart, 6))}
          </h3>
          <div className="week-nav-buttons">
            <button type="button" onClick={() => changeWeek({ week: addDays(weekStart, -7) })}>
              ‹ Previous week
            </button>
            {/* Disabled while on this week: not hidden, so the buttons do not move */}
            <button type="button" onClick={() => changeWeek({})} disabled={showingThisWeek}>
              This week
            </button>
            <button type="button" onClick={() => changeWeek({ week: addDays(weekStart, 7) })}>
              Next week ›
            </button>
          </div>
        </div>

        {load.status === 'loading' && (
          <p role="status" className="summary-loading">
            Generating the summary…
          </p>
        )}

        {load.status === 'error' && (
          <div className="summary-error">
            <p role="alert" className="form-error">
              {load.message}
            </p>
            <button type="button" onClick={tryAgain}>
              Try again
            </button>
          </div>
        )}

        {/* FR-M8-09: a week without records is not an error; it is shown as a message */}
        {load.status === 'ready' && !summary && <p className="summary-empty">{load.data.message}</p>}

        {summary && (
          <>
            <article className="summary" aria-labelledby="summary-title">
              <div className="summary-heading">
                <h4 id="summary-title">Summary of the week</h4>
                {/* FR-M8-05: a visible label; colour alone carries no meaning */}
                <span className="ai-label">AI-generated</span>
              </div>
              {/* Plain text: React escapes it, so the AI's answer is never read as HTML */}
              <p className="summary-text">{summary.text}</p>
              {/* HLX-119: the summary is stored until the records change, so the time it was written is shown */}
              <p className="summary-generated">Written on {formatGeneratedAt(summary.generatedAt)}</p>
              <p className="summary-note">
                Written by an AI from the records listed below. It can be wrong and is not a diagnosis; check the
                records.
              </p>
            </article>

            <section className="card" aria-labelledby="sources-title">
              <h4 id="sources-title">Based on these records</h4>
              <ul className="source-list" aria-label="Based on these records">
                {summary.sources.map((source) => (
                  <li key={`${source.type}-${source.id}`}>
                    <Link to={sourcePath(childBase, source)}>{source.title}</Link>{' '}
                    <span className="source-meta">
                      {sourceLabel(source.type)} · {formatDate(source.date)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="card" aria-labelledby="feedback-title">
              <h4 id="feedback-title">Was this summary useful?</h4>
              <div className="feedback-buttons">
                {RATINGS.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    // FR-M8-06: the selected rating is also marked with aria-pressed
                    aria-pressed={summary.myRating === value}
                    className={summary.myRating === value ? 'feedback-button selected' : 'feedback-button'}
                    onClick={() => rate(value)}
                    disabled={feedback.busy}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p role="status" className="notice">
                {feedback.notice}
              </p>
              {feedback.error && (
                <p role="alert" className="form-error">
                  {feedback.error}
                </p>
              )}
            </section>
          </>
        )}
      </section>
    </main>
  )
}
