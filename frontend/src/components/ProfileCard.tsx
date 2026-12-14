import type { ReactNode } from 'react'
import { BookOpen, GraduationCap, Lock, Sparkles } from 'lucide-react'
import type { StudentProfile } from '../lib/profile'

export function getInitials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'ST'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

interface ProfileCardProps {
  profile: StudentProfile
  /** Fallback department lookup when `profile.department_name` was not populated. */
  departmentLabel?: string | null
  /** Passed ONLY on the account owner's private `/account` page; never passed for other students. */
  ownerEmail?: string | null
  headerAction?: ReactNode
}

export function ProfileCard({
  profile,
  departmentLabel,
  ownerEmail,
  headerAction,
}: ProfileCardProps) {
  const dept = profile.department_name ?? departmentLabel ?? null
  const initials = getInitials(profile.display_name)

  return (
    <div className="space-y-5">
      {/* 1. Basic Student Information */}
      <section
        aria-labelledby="profile-basic-h"
        className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4 min-w-0">
            <div
              aria-hidden="true"
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-navy-900 text-lg font-bold tracking-tight text-white shadow-xs"
            >
              {initials}
            </div>
            <div className="min-w-0">
              <p
                id="profile-basic-h"
                className="text-xs font-semibold tracking-wider text-slate-500 uppercase"
              >
                Student Profile
              </p>
              <h2 className="mt-0.5 truncate text-xl font-bold text-navy-950 sm:text-2xl">
                {profile.display_name}
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                {dept ?? 'Department not specified'}
                {' · '}
                {profile.year_of_study ? `Year ${profile.year_of_study}` : 'Academic year not specified'}
              </p>
            </div>
          </div>

          {headerAction && <div className="shrink-0">{headerAction}</div>}
        </div>

        {ownerEmail && (
          <div className="mt-5 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/90 px-3.5 py-2.5 text-xs text-slate-700">
            <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
            <span className="font-semibold text-slate-800">Account email (private to you):</span>
            <span className="break-all text-slate-700">{ownerEmail}</span>
          </div>
        )}
      </section>

      {/* 2. Academic Information */}
      <section
        aria-labelledby="profile-academic-h"
        className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex items-center gap-2">
          <GraduationCap className="h-4.5 w-4.5 text-navy-900" aria-hidden="true" />
          <h3 id="profile-academic-h" className="text-base font-semibold text-navy-950">
            Academic Information
          </h3>
        </div>

        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl bg-slate-50/90 p-3.5">
            <dt className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Department
            </dt>
            <dd className="mt-1 text-sm font-medium text-slate-900">
              {dept ?? <span className="text-slate-500">Department not specified</span>}
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50/90 p-3.5">
            <dt className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Academic Year
            </dt>
            <dd className="mt-1 text-sm font-medium text-slate-900">
              {profile.year_of_study ? (
                `Year ${profile.year_of_study}`
              ) : (
                <span className="text-slate-500">Academic year not specified</span>
              )}
            </dd>
          </div>
        </dl>
      </section>

      {/* 3. Courses & 4. Interests */}
      <div className="grid gap-5 md:grid-cols-2">
        <section
          aria-labelledby="profile-courses-h"
          className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4.5 w-4.5 text-brand-700" aria-hidden="true" />
              <h3 id="profile-courses-h" className="text-base font-semibold text-navy-950">
                Courses
              </h3>
            </div>
            <span className="text-xs font-medium text-slate-500">{profile.courses.length}</span>
          </div>

          {profile.courses.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No courses added yet.</p>
          ) : (
            <ul className="mt-3.5 flex flex-wrap gap-2" aria-label="Student courses">
              {profile.courses.map((course) => (
                <li
                  key={course}
                  className="rounded-lg border border-blue-200/90 bg-blue-50/80 px-3 py-1 text-xs font-medium text-brand-800 break-words"
                >
                  {course}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="profile-interests-h"
          className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4.5 w-4.5 text-navy-900" aria-hidden="true" />
              <h3 id="profile-interests-h" className="text-base font-semibold text-navy-950">
                Interests
              </h3>
            </div>
            <span className="text-xs font-medium text-slate-500">{profile.interests.length}</span>
          </div>

          {profile.interests.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No interests added yet.</p>
          ) : (
            <ul className="mt-3.5 flex flex-wrap gap-2" aria-label="Student interests">
              {profile.interests.map((interest) => (
                <li
                  key={interest}
                  className="rounded-lg border border-slate-200 bg-slate-100/90 px-3 py-1 text-xs font-medium text-slate-800 break-words"
                >
                  {interest}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
