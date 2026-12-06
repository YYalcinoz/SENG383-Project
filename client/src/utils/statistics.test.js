import { expect, test } from 'vitest'
import { describeSummary, isStatistics } from './statistics.js'

const valid = () => ({
  weekStart: '2026-11-30',
  weekEnd: '2026-12-06',
  total: { done: 2, count: 4, rate: 50 },
  byArea: [
    { area: 'motor', done: 2, count: 3, rate: 67 },
    { area: 'language', done: 0, count: 0, rate: null },
  ],
})

test('describeSummary shows done / count and the rate', () => {
  expect(describeSummary({ done: 3, count: 4, rate: 75 })).toBe('3 / 4, 75%')
})

test('describeSummary tells "no tasks" apart from 0%', () => {
  expect(describeSummary({ done: 0, count: 0, rate: null })).toBe('No tasks this week')
  expect(describeSummary({ done: 0, count: 3, rate: 0 })).toBe('0 / 3, 0%')
})

test('isStatistics accepts a well-formed response', () => {
  expect(isStatistics(valid())).toBe(true)
  expect(isStatistics({ ...valid(), byArea: [] })).toBe(true)
})

test.each([
  ['null', null],
  ['a string', 'x'],
  ['an array', []],
  ['an invalid weekStart', { ...valid(), weekStart: '2026-02-30' }],
  ['a missing weekEnd', { ...valid(), weekEnd: undefined }],
  ['a missing total', { ...valid(), total: undefined }],
  ['a null total', { ...valid(), total: null }],
  ['byArea that is not an array', { ...valid(), byArea: {} }],
  ['a negative count', { ...valid(), total: { done: 0, count: -1, rate: null } }],
  ['a fractional done', { ...valid(), total: { done: 1.5, count: 4, rate: 38 } }],
  ['done greater than count', { ...valid(), total: { done: 5, count: 4, rate: 100 } }],
  ['a rate above 100', { ...valid(), total: { done: 4, count: 4, rate: 101 } }],
  ['a negative rate', { ...valid(), total: { done: 0, count: 4, rate: -1 } }],
  ['a fractional rate', { ...valid(), total: { done: 2, count: 4, rate: 50.5 } }],
  ['a null rate with tasks', { ...valid(), total: { done: 2, count: 4, rate: null } }],
  ['a rate without tasks', { ...valid(), total: { done: 0, count: 0, rate: 0 } }],
  ['an area entry without a name', { ...valid(), byArea: [{ done: 0, count: 0, rate: null }] }],
  ['an area entry that is not an object', { ...valid(), byArea: [null] }],
])('isStatistics rejects %s', (_name, value) => {
  expect(isStatistics(value)).toBe(false)
})
