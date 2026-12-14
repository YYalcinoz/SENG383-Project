import { isValidDate } from './week.js'

// Shared helpers for tasks. The parent and specialist tasks page and the child's
// "My tasks" page use the same formats and order.

// Must match DEVELOPMENT_AREAS in the backend (server/src/routes/tasks.js)
export const DEVELOPMENT_AREAS = [
  { value: 'motor', label: 'Motor' },
  { value: 'language', label: 'Language' },
  { value: 'cognitive', label: 'Cognitive' },
  { value: 'social-emotional', label: 'Social-emotional' },
  { value: 'self-care', label: 'Self-care' },
]

const AREA_LABELS = Object.fromEntries(DEVELOPMENT_AREAS.map(({ value, label }) => [value, label]))

// An unknown value is shown as it is
export const areaLabel = (value) => AREA_LABELS[value] ?? value

const STATUS_LABELS = { todo: 'To do', done: 'Done' }
export const statusLabel = (value) => STATUS_LABELS[value] ?? value

// By due date first, then by id on the same date: the same order as ORDER BY due_date, id in the backend.
// The dates are YYYY-MM-DD, so comparing them as text gives the right result.
export const byDueDate = (a, b) => a.dueDate.localeCompare(b.dueDate) || a.id - b.id

// Is a task from the backend in the expected format? The list goes through this check so that
// an unexpected answer does not break the page but is shown as an error.
export const isTask = (task) =>
  task !== null &&
  typeof task === 'object' &&
  Number.isInteger(task.id) &&
  typeof task.title === 'string' &&
  typeof task.description === 'string' &&
  typeof task.developmentArea === 'string' &&
  isValidDate(task.dueDate) &&
  (task.status === 'todo' || task.status === 'done') &&
  typeof task.assignerName === 'string'
