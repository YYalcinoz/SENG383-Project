import { formatDate, isValidDate, today } from './week.js'

// Helpers for the AI summary page (M8).

// Must match RATINGS in the backend (server/src/routes/summary.js)
export const RATINGS = [
  { value: 'helpful', label: 'Helpful' },
  { value: 'incorrect', label: 'Incorrect info' },
]

// The kinds of sources and the page each one links to (FR-M8-05). The pages have no address per
// record, so the link goes to the page the record is on; an event opens on the schedule page
// with its own week.
const SOURCE_TYPES = {
  task: { label: 'Task', path: () => 'tasks' },
  event: { label: 'Calendar event', path: (date) => `schedule?week=${date}` },
  entry: { label: 'Specialist entry', path: () => 'entries' },
}

// generatedAt comes as ISO 8601 UTC and is shown in the user's own time zone:
// '8 Dec 2026 at 20:55' (HLX-119)
export function formatGeneratedAt(generatedAt) {
  const date = new Date(generatedAt)
  const time = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  return `${formatDate(today(date))} at ${time}`
}

const isTimestamp = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value))

export const sourceLabel = (type) => SOURCE_TYPES[type]?.label ?? type

// childBase: like '/parent/children/2', the start of the child's pages for the user's role
export const sourcePath = (childBase, source) => `${childBase}/${SOURCE_TYPES[source.type].path(source.date)}`

const isSource = (source) =>
  source !== null &&
  typeof source === 'object' &&
  Object.hasOwn(SOURCE_TYPES, source.type) &&
  Number.isInteger(source.id) &&
  typeof source.title === 'string' &&
  isValidDate(source.date)

const isRating = (value) => RATINGS.some((rating) => rating.value === value)

// Is the backend's answer in the expected format? There are two formats: a summary, or
// { summary: null, message } for a week without records. It goes through this check so that
// an unexpected answer does not break the page but is shown as an error.
export function isSummaryResponse(data) {
  if (data === null || typeof data !== 'object') return false
  if (data.summary === null) return typeof data.message === 'string'
  const summary = data.summary
  return (
    summary !== null &&
    typeof summary === 'object' &&
    isValidDate(summary.weekStart) &&
    typeof summary.text === 'string' &&
    summary.aiGenerated === true &&
    isTimestamp(summary.generatedAt) &&
    Array.isArray(summary.sources) &&
    summary.sources.every(isSource) &&
    (summary.myRating === null || isRating(summary.myRating))
  )
}
