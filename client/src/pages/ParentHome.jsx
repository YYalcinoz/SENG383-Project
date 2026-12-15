import ChildList from '../components/ChildList.jsx'
import { useAuth } from '../auth/useAuth.js'

// The modules shown under each child; once a page is added, give it a slug (e.g. slug: 'tasks')
const MODULES = [
  { label: 'Specialists', slug: 'specialists' },
  { label: 'Tasks', slug: 'tasks' },
  { label: 'Schedule', slug: 'schedule' },
  { label: 'Entries', slug: 'entries' },
  { label: 'Documents', slug: 'documents' },
  { label: 'Statistics', slug: 'statistics' },
  { label: 'AI summary', slug: 'summary' },
]

export default function ParentHome() {
  const { user } = useAuth()

  return (
    <main>
      <h1>Parent home</h1>
      <h2>Welcome, {user.name}</h2>
      <ChildList
        title="Your children"
        basePath="/parent"
        modules={MODULES}
        emptyMessage="No children are registered to your account yet."
      />
    </main>
  )
}
