// Shared helpers for calendar events (M3)
import { addDays, isValidDate, weekStartOf } from './week.js'

// Must match EVENT_TYPES in the backend (server/src/routes/schedule.js)
export const EVENT_TYPES = ['school', 'support', 'health', 'sports', 'other']

// The same as TIME_PATTERN in the backend: 00:00–23:59
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/
const isTime = (value) => typeof value === 'string' && TIME_PATTERN.test(value)

// The same order as the backend: date, start time, id
export const byDateAndTime = (a, b) =>
  a.eventDate.localeCompare(b.eventDate) || a.startTime.localeCompare(b.startTime) || a.id - b.id

// '16:00–17:00', or only '16:00' without an end time
export const timeOf = (event) => (event.endTime ? `${event.startTime}–${event.endTime}` : event.startTime)

// Is this an event as the backend sends it? The page sorts and shows these fields, so answers
// go through this check, so that a broken event does not break the page.
export const isEvent = (event) =>
  event !== null &&
  typeof event === 'object' &&
  Number.isInteger(event.id) &&
  event.id > 0 &&
  typeof event.title === 'string' &&
  isValidDate(event.eventDate) &&
  isTime(event.startTime) &&
  (event.endTime === null || isTime(event.endTime)) &&
  EVENT_TYPES.includes(event.eventType) &&
  typeof event.creatorName === 'string'

// Is a week's answer in the expected format: weekStart is a Monday and every event is on a day
// of that week. An event in another week would fall on no day and be lost silently.
export function isScheduleResponse(data) {
  if (data === null || typeof data !== 'object') return false
  if (!isValidDate(data.weekStart) || weekStartOf(data.weekStart) !== data.weekStart) return false
  if (!Array.isArray(data.events)) return false
  const weekEnd = addDays(data.weekStart, 6)
  return data.events.every(
    (event) => isEvent(event) && event.eventDate >= data.weekStart && event.eventDate <= weekEnd
  )
}
