import { Suspense, lazy } from 'react'
import { Routes, Route, Link } from 'react-router-dom'
import Layout from './components/Layout'
import PublicExperienceShell from './components/PublicExperienceShell'
import { Loading, ProtectedRoute } from './components/ProtectedRoute'
import Landing from './pages/Landing'
import About from './pages/About'
import { Login, Register, ForgotPassword, UpdatePassword } from './pages/AuthPages'

// Authenticated portal views remain code-split for lean initial load
const Dashboard = lazy(() => import('./pages/Dashboard'))
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'))
const Account = lazy(() => import('./pages/Account'))
const EditProfile = lazy(() => import('./pages/EditProfile'))
const StudentProfile = lazy(() => import('./pages/StudentProfile'))
const Clubs = lazy(() => import('./pages/Clubs'))
const ClubDetail = lazy(() => import('./pages/ClubDetail'))
const MyClubs = lazy(() => import('./pages/MyClubs'))
const LeaderDashboard = lazy(() => import('./pages/LeaderDashboard'))
const AccessDenied = lazy(() => import('./pages/AccessDenied'))
const StudyGroups = lazy(() => import('./pages/StudyGroups'))
const StudyGroupDetail = lazy(() => import('./pages/StudyGroupDetail'))
const CreateStudyGroup = lazy(() => import('./pages/CreateStudyGroup'))
const MyStudyGroups = lazy(() => import('./pages/MyStudyGroups'))
const Schedules = lazy(() => import('./pages/Schedules'))
const AcademicCalendar = lazy(() => import('./pages/AcademicCalendar'))

function NotFound() {
  return (
    <div className="mx-auto flex flex-1 items-center justify-center py-8">
      <div className="glass-auth-panel w-full max-w-md rounded-3xl p-8 text-center text-white">
        <h1 className="text-2xl font-semibold tracking-tight text-white">Page not found</h1>
        <p className="mt-2 text-sm text-white/75">
          The requested page does not exist or has been moved.
        </p>
        <Link
          to="/"
          className="mt-5 inline-flex items-center justify-center rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-slate-950 shadow-xs transition hover:bg-white/92"
        >
          Return to Campus
        </Link>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route element={<PublicExperienceShell />}>
        <Route path="/" element={<Landing />} />
        <Route path="/about" element={<About />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/update-password" element={<UpdatePassword />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route element={<Layout />}>
        <Route
          path="/dashboard"
          element={
            <Suspense fallback={<Loading label="Loading…" />}>
              <ProtectedRoute><Dashboard /></ProtectedRoute>
            </Suspense>
          }
        />
        <Route
          path="/account"
          element={
            <Suspense fallback={<Loading label="Loading…" />}>
              <ProtectedRoute><Account /></ProtectedRoute>
            </Suspense>
          }
        />
        <Route
          path="/account/edit"
          element={
            <Suspense fallback={<Loading label="Loading…" />}>
              <ProtectedRoute><EditProfile /></ProtectedRoute>
            </Suspense>
          }
        />
        <Route
          path="/profiles/:id"
          element={
            <Suspense fallback={<Loading label="Loading…" />}>
              <ProtectedRoute><StudentProfile /></ProtectedRoute>
            </Suspense>
          }
        />
        <Route
          path="/clubs"
          element={
            <Suspense fallback={<Loading label="Loading…" />}>
              <ProtectedRoute><Clubs /></ProtectedRoute>
            </Suspense>
          }
        />
        <Route
          path="/clubs/:id"
          element={
            <Suspense fallback={<Loading label="Loading…" />}>
              <ProtectedRoute><ClubDetail /></ProtectedRoute>
            </Suspense>
          }
        />
        <Route
          path="/my-clubs"
          element={
            <Suspense fallback={<Loading label="Loading…" />}>
              <ProtectedRoute><MyClubs /></ProtectedRoute>
            </Suspense>
          }
        />
        <Route
          path="/study-groups"
          element={
            <Suspense fallback={<Loading label="Loading…" />}>
              <ProtectedRoute><StudyGroups /></ProtectedRoute>
            </Suspense>
          }
        />
        <Route
          path="/study-groups/create"
          element={
            <Suspense fallback={<Loading label="Loading…" />}>
              <ProtectedRoute><CreateStudyGroup /></ProtectedRoute>
            </Suspense>
          }
        />
        <Route
          path="/study-groups/:id"
          element={
            <Suspense fallback={<Loading label="Loading…" />}>
              <ProtectedRoute><StudyGroupDetail /></ProtectedRoute>
            </Suspense>
          }
        />
        <Route
          path="/my-study-groups"
          element={
            <Suspense fallback={<Loading label="Loading…" />}>
              <ProtectedRoute><MyStudyGroups /></ProtectedRoute>
            </Suspense>
          }
        />
        <Route
          path="/schedules"
          element={
            <Suspense fallback={<Loading label="Loading…" />}>
              <ProtectedRoute><Schedules /></ProtectedRoute>
            </Suspense>
          }
        />
        <Route
          path="/calendar"
          element={
            <Suspense fallback={<Loading label="Loading…" />}>
              <ProtectedRoute><AcademicCalendar /></ProtectedRoute>
            </Suspense>
          }
        />
        <Route
          path="/leader"
          element={
            <Suspense fallback={<Loading label="Loading…" />}>
              <ProtectedRoute><LeaderDashboard /></ProtectedRoute>
            </Suspense>
          }
        />
        <Route
          path="/admin"
          element={
            <Suspense fallback={<Loading label="Loading…" />}>
              <ProtectedRoute><AdminDashboard /></ProtectedRoute>
            </Suspense>
          }
        />
        <Route
          path="/access-denied"
          element={
            <Suspense fallback={<Loading label="Loading…" />}>
              <AccessDenied />
            </Suspense>
          }
        />

      </Route>
    </Routes>
  )
}
