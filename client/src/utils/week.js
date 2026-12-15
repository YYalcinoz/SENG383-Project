// Date helpers for the weekly views. As in the backend, dates are passed as YYYY-MM-DD text and
// the arithmetic is done in UTC, so the browser's time zone or a daylight saving change cannot
// shift a day (the same rules as server/src/utils/week.js).

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

const toDate = (dateString) => new Date(`${dateString}T00:00:00Z`)

// Is this a real calendar day: 2026-02-30 has the right format, but there is no such day
export function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) return false
  const date = toDate(value)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function addDays(dateString, days) {
  const date = toDate(dateString)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

// The Monday of the given day's week
export function weekStartOf(dateString) {
  const dayOfWeek = toDate(dateString).getUTCDay() // 0 = Pazar, 1 = Pazartesi
  return addDays(dateString, -((dayOfWeek + 6) % 7))
}

// The seven days of the week, Monday to Sunday
export const weekDays = (weekStart) => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

// '2026-11-16' → 'Mon 16 Nov'
export const formatDay = (dateString) =>
  toDate(dateString).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

// '2026-11-16' → '16 Nov 2026'
export const formatDate = (dateString) =>
  toDate(dateString).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

// Today's date in the browser's local time (YYYY-MM-DD). Day arithmetic is done in UTC, but
// "today" follows the user's clock: in UTC, 00:00–03:00 at night in Turkey would still be yesterday.
export function today(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
