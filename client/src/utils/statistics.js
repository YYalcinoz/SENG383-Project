import { isValidDate } from './week.js'

// Shared helpers for the weekly statistics (M7).

const isCount = (value) => Number.isInteger(value) && value >= 0

// Is { done, count, rate } valid: done <= count, rate a whole number from 0 to 100; with no tasks
// (count 0) rate must be null, and with tasks it cannot be null
const isSummary = (summary) =>
  summary !== null &&
  typeof summary === 'object' &&
  isCount(summary.done) &&
  isCount(summary.count) &&
  summary.done <= summary.count &&
  (summary.rate === null || (Number.isInteger(summary.rate) && summary.rate >= 0 && summary.rate <= 100)) &&
  (summary.count === 0) === (summary.rate === null)

// Are the statistics from the backend in the expected format? The answer goes through this check
// so that an unexpected answer does not break the page but is shown as an error.
export const isStatistics = (value) =>
  value !== null &&
  typeof value === 'object' &&
  isValidDate(value.weekStart) &&
  isValidDate(value.weekEnd) &&
  isSummary(value.total) &&
  Array.isArray(value.byArea) &&
  value.byArea.every((entry) => isSummary(entry) && typeof entry.area === 'string')

// '3 / 4, 75%', or 'No tasks this week' when there are no tasks. 0 percent and "no tasks" are not the same.
export const describeSummary = ({ done, count, rate }) =>
  count === 0 ? 'No tasks this week' : `${done} / ${count}, ${rate}%`
