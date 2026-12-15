import ChildList from '../components/ChildList.jsx'
import { useAuth } from '../auth/useAuth.js'

// The modules shown under each child; once a page is added, give it a slug (e.g. slug: 'tasks')
const MODULES = [
  { label: 'Tasks', slug: 'tasks' },
  { label: 'Schedule', slug: 'schedule' },
  { label: 'Entries', slug: 'entries' },
  { label: 'Documents', slug: 'documents' },
  { label: 'Statistics', slug: 'statistics' },
  { label: 'AI summary', slug: 'summary' },
]

export default function SpecialistHome() {
  const { user } = useAuth()

  return (
    <main>
      <h1>Specialist home</h1>
      <h2>Welcome, {user.name}</h2>
      <ChildList
        title="Children linked to you"
        basePath="/specialist"
        modules={MODULES}
        emptyMessage="No children are linked to you yet. A parent can link you from their child's Specialists page."
      />
    </main>
  )
}
