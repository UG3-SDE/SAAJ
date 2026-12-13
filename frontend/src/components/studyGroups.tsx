import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../lib/clubs'
import { deriveGroupStatus, joinStudyGroup, leaveStudyGroup, type StudyGroup } from '../lib/studyGroups'
import { formatBaghdad } from '../lib/time'
import { btnCls, secondaryBtnCls } from './ui'

export function GroupStatusBadge({ group }: { group: StudyGroup }) {
  const status = deriveGroupStatus(group)

  if (status === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
        <span className="h-1.5 w-1.5 rounded-full bg-red-500" /> Cancelled
      </span>
    )
  }
  if (status === 'past' || status === 'archived') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" /> {status === 'archived' ? 'Archived' : 'Past Session'}
      </span>
    )
  }
  if (status === 'full') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Full
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> Spaces Available
    </span>
  )
}

export function GroupJoinLeaveButton({
  group,
  onChanged,
}: {
  group: StudyGroup
  onChanged: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const derived = deriveGroupStatus(group)

  if (group.is_organizer) {
    return (
      <span className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-bold text-brand-700">
        Organizer
      </span>
    )
  }

  if (derived === 'archived') return null
  if (derived === 'cancelled') {
    return <span className="text-xs font-medium text-slate-400">Cancelled</span>
  }
  if (derived === 'past') {
    return <span className="text-xs font-medium text-slate-400">Completed</span>
  }

  async function handleToggle() {
    setBusy(true)
    setError('')
    try {
      if (group.is_member) {
        await leaveStudyGroup(group.id)
      } else {
        await joinStudyGroup(group.id)
      }
      onChanged()
    } catch (e) {
      setError(errorMessage(e, 'Could not update membership.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      {group.is_member ? (
        <button
          onClick={handleToggle}
          disabled={busy}
          className={secondaryBtnCls}
        >
          {busy ? 'Leaving…' : 'Leave group'}
        </button>
      ) : derived === 'full' ? (
        <button
          disabled
          className="cursor-not-allowed rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-400"
        >
          Full
        </button>
      ) : (
        <button onClick={handleToggle} disabled={busy} className={btnCls}>
          {busy ? 'Joining…' : 'Join'}
        </button>
      )}
      {error && <p role="alert" className="mt-1 text-xs font-medium text-red-600">{error}</p>}
    </div>
  )
}

export function GroupCard({
  group,
  onChanged,
}: {
  group: StudyGroup
  onChanged: () => void
}) {
  const isFull = group.member_count >= group.capacity
  const percentFilled = Math.min(100, Math.round((group.member_count / group.capacity) * 100))

  return (
    <li className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-800">
            {group.topic}
          </span>
          <GroupStatusBadge group={group} />
        </div>

        <h3 className="mt-3 text-lg font-bold text-navy-900">
          <Link to={`/study-groups/${group.id}`} className="hover:text-brand-600 transition-colors">
            {group.title}
          </Link>
        </h3>

        {group.club_name && (
          <p className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-indigo-700">
            <span>🏛️</span>
            <Link to={`/clubs/${group.club_id}`} className="hover:underline">
              {group.club_name}
            </Link>
          </p>
        )}

        <div className="mt-4 space-y-2 rounded-xl bg-slate-50/80 p-3 text-xs text-slate-600">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">🕒</span>
            <span className="font-medium text-slate-800">{formatBaghdad(group.meeting_at)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">📍</span>
            <span className="font-medium text-slate-800">{group.location}</span>
          </div>

          {/* Progress bar */}
          <div className="pt-1">
            <div className="flex justify-between pb-1 text-[11px] font-medium text-slate-600">
              <span>Spots: {group.member_count} of {group.capacity} filled</span>
              <span>{percentFilled}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full transition-all duration-300 ${
                  isFull ? 'bg-amber-500' : 'bg-brand-600'
                }`}
                style={{ width: `${percentFilled}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
        <Link
          to={`/study-groups/${group.id}`}
          className="text-xs font-semibold text-brand-600 hover:text-brand-800"
        >
          Details →
        </Link>
        <GroupJoinLeaveButton group={group} onChanged={onChanged} />
      </div>
    </li>
  )
}
