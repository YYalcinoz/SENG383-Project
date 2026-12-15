import { Link } from 'react-router-dom'

// modules: [{ label, path? }]. Leave out path while the page does not exist; once the page is
// added, give it a path and the item becomes a link. If a page has more than one list, give each its own
// label.
export default function ModuleList({ modules, label = 'Modules' }) {
  return (
    <nav aria-label={label}>
      <ul className="module-list">
        {modules.map((module) => (
          <li key={module.label}>
            {module.path ? (
              <Link to={module.path}>{module.label}</Link>
            ) : (
              <>
                {module.label} <small>(coming soon)</small>
              </>
            )}
          </li>
        ))}
      </ul>
    </nav>
  )
}
