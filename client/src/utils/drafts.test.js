import { afterEach, expect, test, vi } from 'vitest'
import { clearDrafts, draftKey, editDraftId, readDraft, removeDraft, saveDraft } from './drafts.js'

const FORM = {
  entryDate: '2026-11-19',
  entryType: 'observation',
  developmentArea: 'motor',
  title: 'Ball games',
  observationText: 'Caught a large ball.',
}

afterEach(() => {
  vi.restoreAllMocks()
  sessionStorage.clear()
  localStorage.clear()
})

test('a key has the user, the child and the entry ("new" for the add form)', () => {
  expect(draftKey(7, '3')).toBe('helix.draft.7.3.new')
  expect(draftKey(7, '3', 12)).toBe('helix.draft.7.3.12')
})

test('a saved draft is read back, kept in sessionStorage and never in localStorage', () => {
  saveDraft(draftKey(7, '3'), FORM)

  expect(readDraft(draftKey(7, '3'))).toEqual(FORM)
  expect(sessionStorage.length).toBe(1)
  expect(localStorage.length).toBe(0)
})

test('only the five form fields are kept', () => {
  saveDraft(draftKey(7, '3'), { ...FORM, token: 'secret' })

  expect(JSON.parse(sessionStorage.getItem(draftKey(7, '3')))).toEqual(FORM)
})

test('removeDraft removes the draft', () => {
  saveDraft(draftKey(7, '3'), FORM)
  removeDraft(draftKey(7, '3'))

  expect(readDraft(draftKey(7, '3'))).toBeNull()
})

test.each([
  ['nothing', null],
  ['text that is not JSON', '{not json'],
  ['JSON that is not an object', '"Ball games"'],
  ['JSON null', 'null'],
  ['a missing field', JSON.stringify({ ...FORM, title: undefined })],
  ['a field that is not text', JSON.stringify({ ...FORM, observationText: 42 })],
])('a stored value with %s is not a draft', (_name, stored) => {
  if (stored !== null) sessionStorage.setItem(draftKey(7, '3'), stored)

  expect(readDraft(draftKey(7, '3'))).toBeNull()
})

test('when storage is full or blocked the page goes on without a draft', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('QuotaExceededError')
  })
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('SecurityError')
  })
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
    throw new Error('SecurityError')
  })

  expect(() => saveDraft(draftKey(7, '3'), FORM)).not.toThrow()
  expect(readDraft(draftKey(7, '3'))).toBeNull()
  expect(() => removeDraft(draftKey(7, '3'))).not.toThrow()
})

test('clearDrafts() removes every draft and nothing else', () => {
  saveDraft(draftKey(7, '3'), FORM)
  saveDraft(draftKey(8, '4', 12), FORM)
  sessionStorage.setItem('helix.other', 'kept')

  clearDrafts()

  expect(Object.keys(sessionStorage)).toEqual(['helix.other'])
})

test("clearDrafts(userId) keeps that user's drafts and removes the others", () => {
  saveDraft(draftKey(7, '3'), FORM)
  saveDraft(draftKey(7, '4', 12), FORM)
  saveDraft(draftKey(8, '3'), FORM)
  // A user id that starts with the same digit must not be kept
  saveDraft(draftKey(70, '3'), FORM)

  clearDrafts(7)

  expect(Object.keys(sessionStorage).sort()).toEqual([draftKey(7, '3'), draftKey(7, '4', 12)])
})

test("editDraftId finds the entry of this user and child whose edit was not saved", () => {
  saveDraft(draftKey(7, '3'), FORM)
  expect(editDraftId(7, '3')).toBeNull()

  saveDraft(draftKey(8, '3', 12), FORM)
  saveDraft(draftKey(7, '4', 13), FORM)
  saveDraft(draftKey(7, '33', 14), FORM)
  expect(editDraftId(7, '3')).toBeNull()

  saveDraft(draftKey(7, '3', 15), FORM)
  expect(editDraftId(7, '3')).toBe(15)
})

test('editDraftId ignores keys whose entry part is not an id', () => {
  sessionStorage.setItem('helix.draft.7.3.0', JSON.stringify(FORM))
  sessionStorage.setItem('helix.draft.7.3.1x', JSON.stringify(FORM))

  expect(editDraftId(7, '3')).toBeNull()
})
