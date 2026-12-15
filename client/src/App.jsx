import { Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './auth/ProtectedRoute.jsx'
import RedirectIfAuthenticated from './auth/RedirectIfAuthenticated.jsx'
import RootRedirect from './auth/RootRedirect.jsx'
import AppLayout from './components/AppLayout.jsx'
import ChildHome from './pages/ChildHome.jsx'
import DocumentsPage from './pages/DocumentsPage.jsx'
import EntriesPage from './pages/EntriesPage.jsx'
import LinkedSpecialistsPage from './pages/LinkedSpecialistsPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import MySchedulePage from './pages/MySchedulePage.jsx'
import ParentHome from './pages/ParentHome.jsx'
import SchedulePage from './pages/SchedulePage.jsx'
import SpecialistHome from './pages/SpecialistHome.jsx'
import SummaryPage from './pages/SummaryPage.jsx'
import TasksPage from './pages/TasksPage.jsx'
import MyTasksPage from './pages/MyTasksPage.jsx'
import StatisticsPage from './pages/StatisticsPage.jsx'

// To add a page: write the page component under src/pages and add it to that role's <Route> group,
// e.g. for parent <Route path="/parent/children/:childId/tasks" element={<TasksPage />} />.
// Each role group is protected for its role; a wrong role never sees the page.
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route
        path="/login"
        element={
          <RedirectIfAuthenticated>
            <LoginPage />
          </RedirectIfAuthenticated>
        }
      />

      <Route
        element={
          <ProtectedRoute roles={['parent']}>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/parent" element={<ParentHome />} />
        <Route path="/parent/children/:childId/specialists" element={<LinkedSpecialistsPage />} />
        <Route path="/parent/children/:childId/schedule" element={<SchedulePage />} />
        <Route path="/parent/children/:childId/tasks" element={<TasksPage />} />
        <Route path="/parent/children/:childId/statistics" element={<StatisticsPage />} />
        <Route path="/parent/children/:childId/entries" element={<EntriesPage />} />
        <Route path="/parent/children/:childId/documents" element={<DocumentsPage />} />
        <Route path="/parent/children/:childId/summary" element={<SummaryPage />} />
      </Route>

      <Route
        element={
          <ProtectedRoute roles={['specialist']}>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/specialist" element={<SpecialistHome />} />
        <Route path="/specialist/children/:childId/schedule" element={<SchedulePage />} />
        <Route path="/specialist/children/:childId/tasks" element={<TasksPage />} />
        <Route path="/specialist/children/:childId/statistics" element={<StatisticsPage />} />
        <Route path="/specialist/children/:childId/entries" element={<EntriesPage />} />
        <Route path="/specialist/children/:childId/documents" element={<DocumentsPage />} />
        <Route path="/specialist/children/:childId/summary" element={<SummaryPage />} />
      </Route>

      <Route
        element={
          <ProtectedRoute roles={['child']}>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/child" element={<ChildHome />} />
        <Route path="/child/schedule" element={<MySchedulePage />} />
        <Route path="/child/tasks" element={<MyTasksPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
