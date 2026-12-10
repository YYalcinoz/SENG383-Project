// Unsaved specialist entries. The token is valid for 2 hours; when it expires, the next request
// gets 401 and the app goes to the login page, which used to lose a long entry the specialist
// was writing. While the specialist types, the form is kept here, and after the new login the
// page fills the form again.
//
// sessionStorage, not localStorage: only this tab can read it, and the browser removes it when
// the tab is closed. Every key has the user id, so a draft is only shown to the user who wrote
// it. Logging out removes every draft, and a login removes the drafts of every other user
// (see AuthContext), so nothing is left behind on a shared computer.

const PREFIX = 'helix.draft.'
const FIELDS = ['entryDate', 'entryType', 'developmentArea', 'title', 'observationText']

// entryId: the id of the entry being edited, or 'new' for the "Add an entry" form
export const draftKey = (userId, childId, entryId = 'new') => `${PREFIX}${userId}.${childId}.${entryId}`

// null and other non-objects fail here and land in readDraft's catch
const isDraft = (value) => FIELDS.every((field) => typeof value[field] === 'string')

// Storage can be full or blocked (for example in some private windows); a draft is a
// convenience, so the page goes on without it
export function readDraft(key) {
  try {
    const value = JSON.parse(sessionStorage.getItem(key))
    if (!isDraft(value)) return null
    return Object.fromEntries(FIELDS.map((field) => [field, value[field]]))
  } catch {
    return null
  }
}

export function saveDraft(key, form) {
  try {
    sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(FIELDS.map((field) => [field, form[field]]))))
  } catch {
    // ignored, see readDraft
  }
}

export function removeDraft(key) {
  try {
    sessionStorage.removeItem(key)
  } catch {
    // ignored, see readDraft
  }
}

function draftKeys() {
  try {
    return Object.keys(sessionStorage).filter((key) => key.startsWith(PREFIX))
  } catch {
    return []
  }
}

// Removes every draft (logout), or every draft except those of keepUserId (login)
export function clearDrafts(keepUserId = null) {
  const keep = keepUserId === null ? null : `${PREFIX}${keepUserId}.`
  for (const key of draftKeys()) {
    if (keep === null || !key.startsWith(keep)) removeDraft(key)
  }
}

// The id of an entry of this child whose edit this user had not saved, or null
export function editDraftId(userId, childId) {
  const start = `${PREFIX}${userId}.${childId}.`
  for (const key of draftKeys()) {
    if (!key.startsWith(start)) continue
    const rest = key.slice(start.length)
    if (/^[1-9]\d*$/.test(rest)) return Number(rest)
  }
  return null
}
