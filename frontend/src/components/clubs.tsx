import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Star, Users } from 'lucide-react'
import { errorMessage, joinClub, leaveClub, type Club } from '../lib/clubs'

export function JoinLeaveButton({
  club,
  onChanged,
}: {
  club: Club
  onChanged: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (club.archived_at) {
    return (
      <span className="inline-block text-xs font-medium text-slate-500">
        Archived (Membership closed)
      </span>
    )
  }

  if (club.is_leader) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/90 bg-amber-50/90 px-3 py-1 text-xs font-semibold text-amber-900">
        <Star className="h-3 w-3 fill-amber-500 text-amber-600" aria-hidden="true" />
        Assigned Club Leader
      </span>
    )
  }

  async function toggle() {
    setBusy(true)
    setError('')
    try {
      if (club.is_member) {
        await leaveClub(club.id)
      } else {
        await joinClub(club.id)
      }
      onChanged()
    } catch (e) {
      setError(errorMessage(e, 'Something went wrong. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col items-end">
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        className={
          club.is_member
            ? 'inline-flex min-h-[36px] sm:min-h-[32px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 hover:text-navy-950 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50'
            : 'inline-flex min-h-[36px] sm:min-h-[32px] cursor-pointer items-center justify-center gap-1.5 rounded-full bg-navy-950 px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-navy-800 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50'
        }
      >
        {busy ? 'Please wait…' : club.is_member ? 'Leave club' : 'Join club'}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}

export function StatusBadge({ club }: { club: Club }) {
  if (club.archived_at) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-slate-100/90 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" aria-hidden="true" />
        Archived
      </span>
    )
  }
  if (club.is_leader) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200/90 bg-amber-50/90 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
        <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-600" aria-hidden="true" />
        Leader
      </span>
    )
  }
  if (club.is_member) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-emerald-50/90 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
        Joined
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/75 bg-slate-50/80 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
      Not joined
    </span>
  )
}

function clubInitials(name: string): string {
  const cleaned = name
    .replace(/^UKH\s+/i, '')
    .replace(/\s+Club$/i, '')
    .trim()
  const words = cleaned.split(/\s+/).filter(Boolean)
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase()
  }
  return (cleaned.slice(0, 2) || name.trim().slice(0, 2) || 'CL').toUpperCase()
}

export function ClubCard({
  club,
  onChanged,
}: {
  club: Club
  onChanged: () => void
}) {
  return (
    <li className="group relative flex flex-col justify-between rounded-[22px] border border-white/80 bg-white/92 p-5 shadow-[0_12px_30px_-14px_rgba(7,19,40,0.12),0_2px_6px_-2px_rgba(7,19,40,0.05)] ring-1 ring-slate-900/[0.06] backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 hover:bg-white hover:ring-navy-950/15 hover:shadow-[0_18px_38px_-16px_rgba(7,19,40,0.18)]">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-navy-950/10 bg-navy-950/[0.04] font-mono text-xs font-bold tracking-tight text-navy-950 transition-colors duration-200 group-hover:border-navy-950 group-hover:bg-navy-950 group-hover:text-white"
            >
              {clubInitials(club.name)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold uppercase tracking-[0.11em] text-slate-500">
                {club.category}
              </p>
              <div className="mt-1">
                <StatusBadge club={club} />
              </div>
            </div>
          </div>
          <Link
            to={`/clubs/${club.id}`}
            aria-label={`Open ${club.name}`}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-navy-950"
          >
            <ArrowUpRight
              size={16}
              className="transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>

        <h3 className="mt-4 font-display text-[17.5px] font-semibold leading-snug tracking-tight text-navy-950">
          <Link
            to={`/clubs/${club.id}`}
            className="transition-colors hover:text-brand-700"
          >
            {club.name}
          </Link>
        </h3>

        <p className="mt-2 line-clamp-2 text-[13.5px] leading-relaxed text-slate-600">
          {club.short_description || club.description || 'No description provided yet.'}
        </p>
      </div>

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-200/75 pt-3.5">
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium tabular-nums text-slate-500">
          <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          {club.member_count} {club.member_count === 1 ? 'member' : 'members'}
        </span>
        <JoinLeaveButton club={club} onChanged={onChanged} />
      </div>
    </li>
  )
}
