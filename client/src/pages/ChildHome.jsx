import ModuleList from '../components/ModuleList.jsx'
import { useAuth } from '../auth/useAuth.js'

const MODULES = [
  { label: 'My tasks', path: '/child/tasks' },
  { label: 'My schedule', path: '/child/schedule' },
]

export default function ChildHome() {
  const { user } = useAuth()

  return (
    <main className="child-home">
      <h1>Child home</h1>
      <h2>Welcome, {user.name}</h2>
      <ModuleList modules={MODULES} />
    </main>
  )
}
