import { expect, test } from 'vitest'
import { isChild, isSpecialist } from './specialists.js'

const SPECIALIST = { id: 5, name: 'Mehmet Demir', specialistType: 'teacher', linkedAt: '2026-11-10T09:00:00Z' }

test('isSpecialist accepts a specialist as the backend returns it', () => {
  expect(isSpecialist(SPECIALIST)).toBe(true)
  expect(isSpecialist({ ...SPECIALIST, specialistType: 'special education teacher' })).toBe(true)
})

test.each([
  ['null', null],
  ['text', 'Mehmet'],
  ['a missing id', { ...SPECIALIST, id: undefined }],
  ['an id given as text', { ...SPECIALIST, id: '5' }],
  ['an id of 0', { ...SPECIALIST, id: 0 }],
  ['a negative id', { ...SPECIALIST, id: -5 }],
  ['an id that is not whole', { ...SPECIALIST, id: 5.5 }],
  ['a name that is not text', { ...SPECIALIST, name: 42 }],
  ['an unknown type', { ...SPECIALIST, specialistType: 'nurse' }],
  ['a type in another case', { ...SPECIALIST, specialistType: 'Teacher' }],
  ['a missing linkedAt', { ...SPECIALIST, linkedAt: undefined }],
  ['a linkedAt without the time', { ...SPECIALIST, linkedAt: '2026-11-10' }],
  // The browser would read it as local time
  ['a linkedAt without the Z', { ...SPECIALIST, linkedAt: '2026-11-10T09:00:00' }],
  ['a linkedAt that is not UTC', { ...SPECIALIST, linkedAt: '2026-11-10T09:00:00+03:00' }],
  ['a linkedAt that is not a time', { ...SPECIALIST, linkedAt: '2026-13-45T99:00:00Z' }],
])('isSpecialist rejects %s', (_name, value) => {
  expect(isSpecialist(value)).toBe(false)
})

test('isChild accepts a parent\'s child and a specialist\'s child with the type', () => {
  expect(isChild({ id: 3, name: 'Zeynep Yılmaz' })).toBe(true)
  expect(isChild({ id: 3, name: 'Zeynep Yılmaz', specialistType: 'coach' })).toBe(true)
})

test.each([
  ['null', null],
  ['an id given as text', { id: '3', name: 'Zeynep' }],
  ['an id of 0', { id: 0, name: 'Zeynep' }],
  ['a missing name', { id: 3 }],
  ['an unknown specialist type', { id: 3, name: 'Zeynep', specialistType: 'nurse' }],
  ['a specialist type of null', { id: 3, name: 'Zeynep', specialistType: null }],
])('isChild rejects %s', (_name, value) => {
  expect(isChild(value)).toBe(false)
})
