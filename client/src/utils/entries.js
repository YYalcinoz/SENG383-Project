import { isValidDate } from './week.js'

// Shared helpers for specialist entries (M5). The development areas are the same as for tasks,
// so DEVELOPMENT_AREAS and areaLabel from utils/tasks.js are used for them.

// Must match ENTRY_TYPES in the backend (server/src/routes/entries.js)
export const ENTRY_TYPES = [
  { value: 'observation', label: 'Observation' },
  { value: 'session-note', label: 'Session note' },
  { value: 'evaluation', label: 'Evaluation' },
]

const TYPE_LABELS = Object.fromEntries(ENTRY_TYPES.map(({ value, label }) => [value, label]))

// An unknown value is shown as it is
export const entryTypeLabel = (value) => TYPE_LABELS[value] ?? value

// The newest date first, and on the same date the one saved later first: the same order as
// ORDER BY entry_date DESC, id DESC in the backend. YYYY-MM-DD sorts correctly as text.
export const byEntryDate = (a, b) => b.entryDate.localeCompare(a.entryDate) || b.id - a.id

// Is an entry from the backend in the expected format? The list goes through this check so that
// an unexpected answer does not break the page but is shown as an error.
export const isEntry = (entry) =>
  entry !== null &&
  typeof entry === 'object' &&
  Number.isInteger(entry.id) &&
  isValidDate(entry.entryDate) &&
  typeof entry.entryType === 'string' &&
  typeof entry.developmentArea === 'string' &&
  typeof entry.title === 'string' &&
  typeof entry.observationText === 'string' &&
  typeof entry.authorName === 'string' &&
  typeof entry.isEdited === 'boolean' &&
  typeof entry.isOwn === 'boolean'
