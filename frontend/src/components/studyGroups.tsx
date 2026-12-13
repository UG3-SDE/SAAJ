import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Clock, Landmark, MapPin, Users } from 'lucide-react'
import { errorMessage } from '../lib/clubs'
import { deriveGroupStatus, joinStudyGroup, leaveStudyGroup, type StudyGroup } from '../lib/studyGroups'
import { TIMEZONE, formatBaghdad } from '../lib/time'

export function GroupStatusBadge({ group }: { group: StudyGroup }) {
  const status = deriveGroupStatus(group)

  if (status === 'cancelled') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200/90 bg-red-50/90 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
        <span className="h-1.5 w-1.5 rounded-full bg-red-500" aria-hidden="true" />
        Cancelled
      </span>
    )
  }
  if (status === 'past' || status === 'archived') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-slate-100/90 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" aria-hidden="true" />
        {status === 'archived' ? 'Archived' : 'Past Session'}
      </span>
    )
  }
  if (status === 'full') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/90 bg-amber-50/90 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
        Full
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-emerald-50/90 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
      Spaces Available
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
      <span className="inline-flex items-center rounded-full border border-brand-200/90 bg-brand-50/90 px-3 py-1 text-xs font-semibold text-brand-800">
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
    <div className="flex flex-col items-end">
      {group.is_member ? (
        <button
          type="button"
          onClick={handleToggle}
          disabled={busy}
          className="inline-flex min-h-[36px] sm:min-h-[32px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 hover:text-navy-950 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50"
        >
          {busy ? 'Leaving…' : 'Leave group'}
        </button>
      ) : derived === 'full' ? (
        <button
          type="button"
          disabled
          className="inline-flex min-h-[36px] sm:min-h-[32px] cursor-not-allowed items-center justify-center rounded-full border border-slate-200/80 bg-slate-100 px-3.5 py-1.5 text-xs font-semibold text-slate-400"
        >
          Full
        </button>
      ) : (
        <button
          type="button"
          onClick={handleToggle}
          disabled={busy}
          className="inline-flex min-h-[36px] sm:min-h-[32px] cursor-pointer items-center justify-center gap-1.5 rounded-full bg-navy-950 px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-navy-800 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50"
        >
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
  const meeting = new Date(group.meeting_at)
  const validDate = !Number.isNaN(meeting.getTime())
  const monthShort = validDate
    ? meeting.toLocaleString('en-GB', { month: 'short', timeZone: TIMEZONE })
    : 'TBA'
  const dayNum = validDate
    ? meeting.toLocaleString('en-GB', { day: 'numeric', timeZone: TIMEZONE })
    : '—'

  return (
    <li className="group relative flex flex-col justify-between rounded-[22px] border border-white/80 bg-white/92 p-5 shadow-[0_12px_30px_-14px_rgba(7,19,40,0.12),0_2px_6px_-2px_rgba(7,19,40,0.05)] ring-1 ring-slate-900/[0.06] backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 hover:bg-white hover:ring-navy-950/15 hover:shadow-[0_18px_38px_-16px_rgba(7,19,40,0.18)]">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <time
              dateTime={group.meeting_at}
              className="flex w-11 shrink-0 flex-col items-center overflow-hidden rounded-xl border border-navy-950/12 bg-white text-center shadow-2xs"
            >
              <span className="w-full bg-navy-950 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-white/90">
                {monthShort}
              </span>
              <strong className="py-1 font-mono text-base font-bold leading-none tabular-nums text-navy-950">
                {dayNum}
              </strong>
            </time>
            <div className="min-w-0">
              <p
                className="truncate text-[11px] font-semibold uppercase tracking-[0.09em] text-slate-500"
                title={group.topic}
              >
                {group.topic}
              </p>
              <div className="mt-1">
                <GroupStatusBadge group={group} />
              </div>
            </div>
          </div>

          <Link
            to={`/study-groups/${group.id}`}
            aria-label={`Open ${group.title}`}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-navy-950"
          >
            <ArrowUpRight
              size={16}
              className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>

        <h3 className="mt-4 font-display text-[17px] font-semibold leading-snug tracking-tight text-navy-950">
          <Link to={`/study-groups/${group.id}`} className="transition-colors hover:text-brand-700">
            {group.title}
          </Link>
        </h3>

        {group.club_name && (
          <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <Landmark className="h-3.5 w-3.5 shrink-0 text-brand-600" aria-hidden="true" />
            <Link
              to={`/clubs/${group.club_id}`}
              className="truncate font-semibold text-navy-900 transition hover:text-brand-700 hover:underline"
            >
              {group.club_name}
            </Link>
          </p>
        )}

        <div className="mt-4 space-y-2 rounded-2xl border border-slate-200/70 bg-slate-50/80 p-3.5 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="font-mono text-[12px] font-medium tabular-nums text-slate-800">
              {formatBaghdad(group.meeting_at)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="truncate font-medium text-slate-800">{group.location}</span>
          </div>

          {/* Capacity progress bar */}
          <div className="pt-1.5">
            <div className="flex items-center justify-between pb-1.5 text-[11px] font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3 w-3 text-slate-400" aria-hidden="true" />
                Spots: {group.member_count} of {group.capacity} filled
              </span>
              <span className="font-mono font-semibold tabular-nums text-navy-950">
                {percentFilled}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/90">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isFull ? 'bg-amber-500' : 'bg-navy-950'
                }`}
                style={{ width: `${percentFilled}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-200/75 pt-3.5">
        <Link
          to={`/study-groups/${group.id}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-navy-900 transition hover:text-brand-700"
        >
          Details
          <ArrowUpRight size={13} aria-hidden="true" />
        </Link>
        <GroupJoinLeaveButton group={group} onChanged={onChanged} />
      </div>
    </li>
  )
}
