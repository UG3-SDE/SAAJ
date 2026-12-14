import { Link, useLocation } from 'react-router-dom'
import { Pencil } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { useMyProfile } from '../lib/profile'
import { Loading } from '../components/ProtectedRoute'
import { ProfileCard } from '../components/ProfileCard'
import { Notice, btnCls } from '../components/ui'

export default function Account() {
  const { user } = useAuth()
  const { profile, loading, error, reload } = useMyProfile(user!.id)
  const saved = (useLocation().state as { saved?: boolean } | null)?.saved

  if (loading) return <Loading label="Loading your account…" />
  if (error) {
    return (
      <div className="max-w-3xl">
        <Notice kind="error">{error}</Notice>
        <button className={btnCls} onClick={reload}>
          Try again
        </button>
      </div>
    )
  }
  if (!profile) return <Notice kind="error">No profile was found for this account.</Notice>

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-950">My account</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage the academic details, courses, and interests visible to fellow UKH students.
          </p>
        </div>
      </div>

      {saved && <Notice kind="success">Your profile was saved.</Notice>}

      <ProfileCard
        profile={profile}
        departmentLabel={profile.department_name}
        ownerEmail={profile.email}
        headerAction={
          <Link to="/account/edit" className={btnCls}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit profile
          </Link>
        }
      />
    </div>
  )
}
