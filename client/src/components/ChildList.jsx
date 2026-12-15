import { useEffect, useState } from 'react'
import { apiFetch } from '../api.js'
import Loading from './Loading.jsx'
import ModuleList from './ModuleList.jsx'
import { byName } from '../utils/names.js'
import { isChild } from '../utils/specialists.js'
import './ChildList.css'

// Lists the user's children (GET /api/children) and shows each child's module links under
// the child. The links are built only from the children the backend returns; access is
// still checked by requireChildAccess in the backend.
//
// basePath: the role's base path ('/parent' or '/specialist')
// modules: [{ label, slug? }]. Leave out slug while the page does not exist; once the page is
// added, give it a slug and the item becomes a link to {basePath}/children/{childId}/{slug}.
export default function ChildList({ title, basePath, modules, emptyMessage }) {
  const [state, setState] = useState({ status: 'loading' })

  useEffect(() => {
    // If the page closes before the answer (e.g. logout), the answer is not written to state
    let ignore = false

    apiFetch('/api/children')
      .then((data) => {
        // An unexpected answer must not break the page; it is shown as an error
        if (!Array.isArray(data?.children) || !data.children.every(isChild)) {
          throw new Error('Unexpected response from the server')
        }
        // In Turkish alphabetical order; SQLite's ORDER BY puts Ç, Ö, Ş, Ü, İ after Z
        if (!ignore) setState({ status: 'ready', children: [...data.children].sort(byName) })
      })
      .catch((err) => {
        if (!ignore) setState({ status: 'error', message: err.message })
      })

    return () => {
      ignore = true
    }
  }, [])

  return (
    <section className="child-list" aria-labelledby="child-list-title">
      <h2 id="child-list-title">{title}</h2>
      {state.status === 'loading' && <Loading />}
      {state.status === 'error' && <p role="alert">{state.message}</p>}
      {state.status === 'ready' && state.children.length === 0 && <p>{emptyMessage}</p>}
      {state.status === 'ready' &&
        state.children.map((child) => (
          <article key={child.id} className="child-card" aria-labelledby={`child-${child.id}`}>
            <h3 id={`child-${child.id}`}>
              {child.specialistType ? `${child.name} (${child.specialistType})` : child.name}
            </h3>
            <ModuleList
              label={`${child.name} modules`}
              modules={modules.map(({ label, slug }) => ({
                label,
                path: slug
                  ? `${basePath}/children/${encodeURIComponent(child.id)}/${slug}`
                  : undefined,
              }))}
            />
          </article>
        ))}
    </section>
  )
}
