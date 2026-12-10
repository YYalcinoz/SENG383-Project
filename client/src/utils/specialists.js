// Must match SPECIALIST_TYPES in the backend (server/src/routes/specialists.js)
export const SPECIALIST_TYPES = ['teacher', 'psychologist', 'doctor', 'special education teacher', 'coach']

const isId = (value) => Number.isInteger(value) && value > 0

// linkedAt is ISO 8601 in UTC, as the backend writes it ("2026-11-09T10:00:00Z")
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/
const isTimestamp = (value) => typeof value === 'string' && TIMESTAMP.test(value) && !Number.isNaN(Date.parse(value))

// A linked specialist as GET and POST /api/children/:childId/specialists return it. An unexpected
// answer is shown as an error instead of breaking the page.
export const isSpecialist = (specialist) =>
  specialist !== null &&
  typeof specialist === 'object' &&
  isId(specialist.id) &&
  typeof specialist.name === 'string' &&
  SPECIALIST_TYPES.includes(specialist.specialistType) &&
  isTimestamp(specialist.linkedAt)

// A child as GET /api/children returns it. specialistType is only in a specialist's list.
export const isChild = (child) =>
  child !== null &&
  typeof child === 'object' &&
  isId(child.id) &&
  typeof child.name === 'string' &&
  (child.specialistType === undefined || SPECIALIST_TYPES.includes(child.specialistType))
