import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Loading } from '../components/ProtectedRoute'
import { ProfileCard } from '../components/ProfileCard'
import { Notice, btnCls, secondaryBtnCls } from '../components/ui'
import { useAuth } from '../lib/auth'
import { useStudentProfile } from '../lib/profile'

/**
 * Protected student profile view (`/profiles/:id`).
 * Displays only permitted student-visible information (display name, department, year, courses, interests).
 * Private account email and edit controls for other students are never rendered.
 */
export default function StudentProfile() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { profile, loading, error, invalidId, reload } = useStudentProfile(id)

  if (loading) return <Loading label="Loading student profile…" />

  if (error) {
    return (
      <div className="mx-auto max-w-3xl">
        <Notice kind="error">{error}</Notice>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={btnCls} onClick={reload}>
            Try again
          </button>
          <Link to="/dashboard" className={secondaryBtnCls}>
            Back to dashboard
          </Link>
        </div>
      </div>
    )
  }

  if (invalidId || !profile) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200/90 bg-white p-6 text-center shadow-xs sm:p-8">
        <h1 className="text-xl font-bold text-navy-950">Student profile not found</h1>
        <p className="mt-2 text-sm text-slate-600">
          This student profile does not exist or may no longer be available.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <Link to="/clubs" className={btnCls}>
            Browse clubs
          </Link>
          <Link to="/dashboard" className={secondaryBtnCls}>
            Dashboard
          </Link>
        </div>
      </div>
    )
  }

  const isSelf = user?.id === profile.id

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/dashboard'))}
          className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-navy-950 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back
        </button>

        {isSelf && (
          <Link to="/account" className={secondaryBtnCls}>
            View my account
          </Link>
        )}
      </div>

      <ProfileCard profile={profile} />
    </div>
  )
}
