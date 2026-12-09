import { expect, test } from 'vitest'
import { byDateAndTime, EVENT_TYPES, isEvent, isScheduleResponse, timeOf } from './events.js'

const event = (changes = {}) => ({
  id: 1,
  title: 'Swimming class',
  eventDate: '2026-11-18',
  startTime: '16:00',
  endTime: '17:00',
  eventType: 'sports',
  creatorName: 'Ayşe Yılmaz',
  createdAt: '2026-11-10T08:00:00Z',
  ...changes,
})

const week = (events, weekStart = '2026-11-16') => ({ weekStart, weekEnd: '2026-11-22', events })

test('has the five event types of the backend', () => {
  expect(EVENT_TYPES).toEqual(['school', 'support', 'health', 'sports', 'other'])
})

test('orders events by date, then start time, then id', () => {
  const events = [
    event({ id: 3, eventDate: '2026-11-19', startTime: '09:00' }),
    event({ id: 2, startTime: '16:00' }),
    event({ id: 1, startTime: '16:00' }),
    event({ id: 4, startTime: '08:30' }),
  ]
  expect([...events].sort(byDateAndTime).map((e) => e.id)).toEqual([4, 1, 2, 3])
})

test('shows the time with or without an end time', () => {
  expect(timeOf(event())).toBe('16:00–17:00')
  expect(timeOf(event({ endTime: null }))).toBe('16:00')
})

test('accepts an event in the API format, with or without an end time', () => {
  expect(isEvent(event())).toBe(true)
  expect(isEvent(event({ endTime: null }))).toBe(true)
  expect(isEvent(event({ startTime: '00:00', endTime: '23:59', eventType: 'other' }))).toBe(true)
})

test.each([
  ['null', null],
  ['text', 'event'],
  ['a missing id', event({ id: undefined })],
  ['an id that is not a whole number', event({ id: '1' })],
  ['an id of 0', event({ id: 0 })],
  ['a missing title', event({ title: undefined })],
  ['a date that does not exist', event({ eventDate: '2026-02-30' })],
  ['a start time that is not HH:MM', event({ startTime: '4pm' })],
  ['a start time of 24:00', event({ startTime: '24:00' })],
  ['a missing start time', event({ startTime: undefined })],
  ['an end time that is not HH:MM', event({ endTime: '5' })],
  ['a missing end time (it is null, not left out)', event({ endTime: undefined })],
  ['an unknown event type', event({ eventType: 'party' })],
  ['a missing creator name', event({ creatorName: undefined })],
])('rejects %s as an event', (_name, value) => {
  expect(isEvent(value)).toBe(false)
})

test('accepts a week with its events, and an empty week', () => {
  expect(isScheduleResponse(week([event(), event({ id: 2, eventDate: '2026-11-16' }), event({ id: 3, eventDate: '2026-11-22' })]))).toBe(true)
  expect(isScheduleResponse(week([]))).toBe(true)
})

test.each([
  ['null', null],
  ['a list', []],
  ['a missing weekStart', { events: [] }],
  ['a weekStart that is not a date', week([], 'monday')],
  ['a weekStart that is not a Monday', week([], '2026-11-18')],
  ['events that are not a list', { weekStart: '2026-11-16', events: 'none' }],
  ['a broken event', week([event({ startTime: '4pm' })])],
  ['an event before the week', week([event({ eventDate: '2026-11-15' })])],
  ['an event after the week', week([event({ eventDate: '2026-11-23' })])],
])('rejects %s as the response of a week', (_name, value) => {
  expect(isScheduleResponse(value)).toBe(false)
})
