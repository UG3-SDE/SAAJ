import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage, joinClub, leaveClub, type Club } from '../lib/clubs'
import { btnCls, secondaryBtnCls } from './ui'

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
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800">
        <span>⭐</span> Assigned Club Leader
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
    <div>
      <button
        onClick={toggle}
        disabled={busy}
        className={
          club.is_member
            ? secondaryBtnCls
            : btnCls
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
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" /> Archived
      </span>
    )
  }
  if (club.is_leader) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 shadow-2xs">
        <span>★</span> Leader
      </span>
    )
  }
  if (club.is_member) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 shadow-2xs">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Joined
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
      Not joined
    </span>
  )
}

export function ClubCard({
  club,
  onChanged,
}: {
  club: Club
  onChanged: () => void
}) {
  return (
    <li className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
            {club.category}
          </span>
          <StatusBadge club={club} />
        </div>

        <h3 className="mt-3 text-lg font-bold text-navy-900">
          <Link to={`/clubs/${club.id}`} className="hover:text-brand-600 transition-colors">
            {club.name}
          </Link>
        </h3>

        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
          {club.short_description || club.description || 'No description provided yet.'}
        </p>
      </div>

      <div className="mt-5 border-t border-slate-100 pt-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500">
            👥 {club.member_count} {club.member_count === 1 ? 'member' : 'members'}
          </span>
          <JoinLeaveButton club={club} onChanged={onChanged} />
        </div>
      </div>
    </li>
  )
}
