import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { apiFetch } from '../api.js'
import { useAuth } from '../auth/useAuth.js'
import { ROLE_HOME } from '../auth/roles.js'
import Loading from '../components/Loading.jsx'
import { useChild, VALID_CHILD_ID } from '../hooks/useChild.js'
import { draftKey, editDraftId, readDraft, removeDraft, saveDraft } from '../utils/drafts.js'
import { byEntryDate, ENTRY_TYPES, entryTypeLabel, isEntry } from '../utils/entries.js'
import { areaLabel, DEVELOPMENT_AREAS } from '../utils/tasks.js'
import { formatDate, today } from '../utils/week.js'
import './EntriesPage.css'

const EMPTY_FORM = { entryDate: '', entryType: '', developmentArea: '', title: '', observationText: '' }

// Missing fields are shown without sending a request (FR-M5-02), in the same order as in the form and the
// backend.
// Other errors (e.g. a future date) come from the backend.
function missingField(form) {
  if (!form.entryDate) return 'Date is required'
  if (!ENTRY_TYPES.some(({ value }) => value === form.entryType)) return 'Choose an entry type'
  if (!DEVELOPMENT_AREAS.some(({ value }) => value === form.developmentArea)) return 'Choose a development area'
  if (!form.title.trim()) return 'Title is required'
  if (!form.observationText.trim()) return 'Text is required'
  return null
}

const sameForm = (a, b) => Object.keys(EMPTY_FORM).every((field) => a[field] === b[field])

const toBody = (form) => ({
  entryDate: form.entryDate,
  entryType: form.entryType,
  developmentArea: form.developmentArea,
  title: form.title.trim(),
  observationText: form.observationText.trim(),
})

// The same form for adding and editing. idPrefix makes the labels point to the right fields when
// two forms are open on the page. If onSave fails, the error it throws is shown in the form and
// nothing typed is lost. If onCancel is given (editing), a Cancel button appears and the first field gets
// focus.
// storageKey: where the unsaved form is kept (utils/drafts.js), so it comes back after the login
// that follows an expired session.
function EntryForm({ idPrefix, label, initial = EMPTY_FORM, storageKey, submitLabel, busyLabel, onSave, onCancel }) {
  // The form as it was opened; a draft is only kept while the form differs from it
  const [start] = useState(initial)
  const [restored] = useState(() => readDraft(storageKey))
  const [form, setForm] = useState(restored ?? initial)
  const [error, setError] = useState('')
  // While the request runs the button is disabled and no second request is sent
  const [busy, setBusy] = useState(false)
  const firstField = useRef(null)
  const editing = Boolean(onCancel)

  useEffect(() => {
    if (editing) firstField.current?.focus()
  }, [editing])

  useEffect(() => {
    if (sameForm(form, start)) removeDraft(storageKey)
    else saveDraft(storageKey, form)
  }, [form, start, storageKey])

  const setField = (name) => (event) => setForm((prev) => ({ ...prev, [name]: event.target.value }))
  const id = (name) => `${idPrefix}-${name}`

  async function handleSubmit(event) {
    event.preventDefault()
    if (busy) return // a double click must not send a second request

    const missing = missingField(form)
    if (missing) return setError(missing)

    setError('')
    setBusy(true)
    try {
      await onSave(toBody(form))
      removeDraft(storageKey)
      // The add form is emptied for the next entry; the edit form closes anyway
      if (!editing) setForm(EMPTY_FORM)
    } catch (err) {
      // The backend message is shown as it is (e.g. "Date cannot be in the future")
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    // noValidate: we check the fields ourselves instead of the browser, so the message always appears in the
    // same place
    <form className="entry-form" aria-label={label} onSubmit={handleSubmit} noValidate>
      <div className="form-row">
        <div className="form-field">
          <label htmlFor={id('date')}>Date</label>
          {/* max: the date picker does not offer future days; the real check is in the backend */}
          <input
            id={id('date')}
            ref={firstField}
            type="date"
            max={today()}
            value={form.entryDate}
            onChange={setField('entryDate')}
          />
        </div>
        <div className="form-field">
          <label htmlFor={id('type')}>Entry type</label>
          <select id={id('type')} value={form.entryType} onChange={setField('entryType')}>
            <option value="">Choose a type</option>
            {ENTRY_TYPES.map(({ value, label: typeLabel }) => (
              <option key={value} value={value}>
                {typeLabel}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor={id('area')}>Development area</label>
          <select id={id('area')} value={form.developmentArea} onChange={setField('developmentArea')}>
            <option value="">Choose an area</option>
            {DEVELOPMENT_AREAS.map(({ value, label: areaName }) => (
              <option key={value} value={value}>
                {areaName}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="form-field">
        <label htmlFor={id('title')}>Title</label>
        <input id={id('title')} type="text" maxLength={200} value={form.title} onChange={setField('title')} />
      </div>
      <div className="form-field">
        <label htmlFor={id('text')}>Text</label>
        <textarea
          id={id('text')}
          maxLength={5000}
          value={form.observationText}
          onChange={setField('observationText')}
        />
      </div>
      {restored && !sameForm(form, start) && (
        <p className="draft-note">Your unsaved text was kept. Check it and save it again.</p>
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="form-buttons">
        <button type="submit" disabled={busy}>
          {busy ? busyLabel : submitLabel}
        </button>
        {editing && (
          <button
            type="button"
            onClick={() => {
              // Cancel means the changes are not wanted, so they are not kept either
              removeDraft(storageKey)
              onCancel()
            }}
            disabled={busy}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

// FR-M5-01 … FR-M5-06: the parent and linked specialists see all of the child's entries;
// a linked specialist adds entries and edits their own. Access is enforced by the backend
// (requireRole and requireChildAccess, and only the author may edit); this page only
// hides what a user cannot do anyway. The child has no route to this page.
//
// Each child gets a new copy of the page (key), as on LinkedSpecialistsPage: the forms then
// never carry what was typed for one child, or its draft, to another child's page.
export default function EntriesPage() {
  const { childId } = useParams()
  return <ChildEntries key={childId} childId={childId} />
}

function ChildEntries({ childId }) {
  const { user } = useAuth()
  const validId = VALID_CHILD_ID.test(childId)
  const childState = useChild(childId)
  const home = ROLE_HOME[user.role]
  const isSpecialist = user.role === 'specialist'
  const userId = user.id

  const path = `/api/children/${encodeURIComponent(childId)}/entries`

  // The list of entries: { path, status: 'ready' | 'error', entries?, message? }. path keeps which
  // child the result belongs to; when the child changes, the old child's entries are never shown, not even
  // for a moment.
  const [result, setResult] = useState(null)
  const [notice, setNotice] = useState('')
  // The id of the entry being edited; one entry is edited at a time
  const [editingId, setEditingId] = useState(null)

  // When editing closes (Save or Cancel), focus returns to that entry's Edit button instead of the
  // top of the page. The buttons are kept by id; focus is given once the button is on the screen.
  const editButtons = useRef(new Map())
  const returnFocusTo = useRef(null)

  useEffect(() => {
    if (editingId !== null || returnFocusTo.current === null) return
    editButtons.current.get(returnFocusTo.current)?.focus()
    returnFocusTo.current = null
  }, [editingId])

  useEffect(() => {
    if (!validId) return
    // If the page closes or the child changes before the answer, the answer is not written to state
    let ignore = false

    apiFetch(path)
      .then((data) => {
        if (!Array.isArray(data?.entries) || !data.entries.every(isEntry)) {
          throw new Error('Unexpected response from the server')
        }
        if (ignore) return
        setResult({ path, status: 'ready', entries: [...data.entries].sort(byEntryDate) })
        // An edit that was not saved before the session expired opens again, if the entry is
        // still this user's own; otherwise its draft is of no use
        const draftId = editDraftId(userId, childId)
        if (draftId === null) return
        if (data.entries.some((e) => e.id === draftId && e.isOwn)) setEditingId(draftId)
        else removeDraft(draftKey(userId, childId, draftId))
      })
      .catch((err) => {
        if (!ignore) setResult({ path, status: 'error', message: err.message })
      })

    return () => {
      ignore = true
    }
  }, [path, validId, userId, childId])

  const load = result?.path === path ? result : { status: 'loading' }

  // Changes the entries in the list; does nothing if the result belongs to another child
  const updateEntries = (change) =>
    setResult((prev) =>
      prev?.path === path && prev.status === 'ready'
        ? { ...prev, entries: change(prev.entries).sort(byEntryDate) }
        : prev,
    )

  async function addEntry(body) {
    setNotice('')
    const { entry } = await apiFetch(path, { method: 'POST', body })
    if (!isEntry(entry)) throw new Error('Unexpected response from the server')
    updateEntries((entries) => [...entries, entry])
    setNotice(`Entry added: ${entry.title}`)
  }

  async function saveEntry(id, body) {
    setNotice('')
    const { entry } = await apiFetch(`${path}/${id}`, { method: 'PATCH', body })
    if (!isEntry(entry)) throw new Error('Unexpected response from the server')
    updateEntries((entries) => entries.map((e) => (e.id === id ? entry : e)))
    setNotice(`Entry saved: ${entry.title}`)
    closeEditor(id)
  }

  function startEditing(id) {
    setNotice('')
    setEditingId(id)
  }

  function closeEditor(id) {
    returnFocusTo.current = id
    setEditingId(null)
  }

  // The child's error comes first, then the list's (with an invalid id no request is sent at all)
  const pageError =
    childState.status === 'error' ? childState.error : load.status === 'error' ? load.message : null

  if (pageError) {
    return (
      <main className="entries-page">
        <h1>Specialist entries</h1>
        <p role="alert" className="form-error">
          {pageError}
        </p>
        <Link to={home}>Back to home</Link>
      </main>
    )
  }

  if (childState.status === 'loading') return <Loading />

  const { child } = childState

  return (
    <main className="entries-page">
      <h1>Specialist entries</h1>
      <h2>{child.name}</h2>
      <Link to={home}>Back to home</Link>

      <p role="status" className="notice">
        {notice}
      </p>

      <section aria-labelledby="entry-list-title">
        <h3 id="entry-list-title">Entries</h3>
        {load.status === 'loading' ? (
          <Loading />
        ) : load.entries.length === 0 ? (
          <p>No entries yet.</p>
        ) : (
          <ul className="entry-list" aria-label="Entries">
            {load.entries.map((entry) => (
              <li key={entry.id} className="entry-item" aria-labelledby={`entry-${entry.id}`}>
                {editingId === entry.id ? (
                  <>
                    <strong id={`entry-${entry.id}`} className="entry-title">
                      Editing: {entry.title}
                    </strong>
                    <EntryForm
                      idPrefix={`edit-${entry.id}`}
                      label={`Edit ${entry.title}`}
                      initial={{
                        entryDate: entry.entryDate,
                        entryType: entry.entryType,
                        developmentArea: entry.developmentArea,
                        title: entry.title,
                        observationText: entry.observationText,
                      }}
                      storageKey={draftKey(userId, childId, entry.id)}
                      submitLabel="Save"
                      busyLabel="Saving…"
                      onSave={(body) => saveEntry(entry.id, body)}
                      onCancel={() => closeEditor(entry.id)}
                    />
                  </>
                ) : (
                  <>
                    <div className="entry-heading">
                      <strong id={`entry-${entry.id}`} className="entry-title">
                        {entry.title}
                      </strong>
                      {/* FR-M5-05: being edited is also said in words; colour alone carries no meaning */}
                      {entry.isEdited && <span className="entry-edited">Edited</span>}
                    </div>
                    {/* Shared .area-tag, same colours as tasks and the summary; the name is always written */}
                    <p className="entry-meta">
                      {entryTypeLabel(entry.entryType)} ·{' '}
                      <span className="area-tag" data-area={entry.developmentArea}>
                        {areaLabel(entry.developmentArea)}
                      </span>{' '}
                      · {formatDate(entry.entryDate)} · by {entry.authorName}
                    </p>
                    <p className="entry-text">{entry.observationText}</p>
                    {/* The backend also allows only the author to edit (FR-M5-04) */}
                    {entry.isOwn && (
                      <button
                        type="button"
                        className="entry-edit"
                        aria-label={`Edit ${entry.title}`}
                        ref={(button) => {
                          if (button) editButtons.current.set(entry.id, button)
                          else editButtons.current.delete(entry.id)
                        }}
                        onClick={() => startEditing(entry.id)}
                        disabled={editingId !== null}
                      >
                        Edit
                      </button>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* FR-M5-01: only a specialist adds entries; a parent never sees the form (the backend rejects it too) */}
      {isSpecialist && (
        <section className="card" aria-labelledby="add-entry-title">
          <h3 id="add-entry-title">Add an entry</h3>
          <EntryForm
            idPrefix="new-entry"
            label="Add an entry"
            storageKey={draftKey(userId, childId)}
            submitLabel="Add entry"
            busyLabel="Adding…"
            onSave={addEntry}
          />
        </section>
      )}
    </main>
  )
}
