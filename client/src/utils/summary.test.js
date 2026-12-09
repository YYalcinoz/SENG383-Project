import { expect, test } from 'vitest'
import { formatGeneratedAt, isSummaryResponse, sourceLabel, sourcePath } from './summary.js'

const summary = (extra = {}) => ({
  summary: {
    weekStart: '2026-11-16',
    text: 'Text',
    aiGenerated: true,
    cached: false,
    generatedAt: '2026-12-08T09:55:00Z',
    sources: [{ type: 'entry', id: 3, title: 'Reading aloud', date: '2026-11-18' }],
    myRating: null,
    ...extra,
  },
})

test('sourcePath links each type to the page of its records; an event opens its own week', () => {
  const base = '/parent/children/2'
  expect(sourcePath(base, { type: 'task', id: 1, date: '2026-11-17' })).toBe('/parent/children/2/tasks')
  expect(sourcePath(base, { type: 'event', id: 2, date: '2026-11-18' })).toBe('/parent/children/2/schedule?week=2026-11-18')
  expect(sourcePath(base, { type: 'entry', id: 3, date: '2026-11-18' })).toBe('/parent/children/2/entries')
})

test('sourceLabel names the types and shows an unknown type as it is', () => {
  expect(sourceLabel('event')).toBe('Calendar event')
  expect(sourceLabel('other')).toBe('other')
})

test.each([
  ['a summary', summary()],
  ['a summary with a rating', summary({ myRating: 'incorrect' })],
  ['a summary without sources', summary({ sources: [] })],
  ['a week without records', { summary: null, message: 'There are no records for this week' }],
])('isSummaryResponse accepts %s', (_name, data) => {
  expect(isSummaryResponse(data)).toBe(true)
})

test.each([
  ['null', null],
  ['no summary field', {}],
  ['no summary and no message', { summary: null }],
  ['an invalid week', summary({ weekStart: '2026-02-30' })],
  ['a text that is not text', summary({ text: 42 })],
  ['aiGenerated false', summary({ aiGenerated: false })],
  ['a missing generatedAt', summary({ generatedAt: undefined })],
  ['a generatedAt that is not a time', summary({ generatedAt: 'yesterday' })],
  ['sources that are not a list', summary({ sources: 'none' })],
  ['a source of an unknown type', summary({ sources: [{ type: 'file', id: 1, title: 'x', date: '2026-11-17' }] })],
  ['a source without an id', summary({ sources: [{ type: 'task', title: 'x', date: '2026-11-17' }] })],
  ['a source with an invalid date', summary({ sources: [{ type: 'task', id: 1, title: 'x', date: 'today' }] })],
  ['an unknown rating', summary({ myRating: 'great' })],
  ['a missing rating', summary({ myRating: undefined })],
])('isSummaryResponse rejects %s', (_name, data) => {
  expect(isSummaryResponse(data)).toBe(false)
})

// Testler her zaman Europe/Istanbul saatinde (UTC+3) çalışır (vite.config.js, HLX-115)
test('formatGeneratedAt shows the date and the time of the summary in the local time zone', () => {
  expect(formatGeneratedAt('2026-12-08T09:55:00Z')).toBe('8 Dec 2026 at 12:55')
})

test('formatGeneratedAt shows the local date when the local time is already the next day', () => {
  expect(formatGeneratedAt('2026-12-08T22:30:00Z')).toBe('9 Dec 2026 at 01:30')
})
