import { Link } from 'react-router-dom'
import { ArrowRight, Plus } from 'lucide-react'
import { Loading } from '../components/ProtectedRoute'
import { GroupCard } from '../components/studyGroups'
import { Notice, btnCls } from '../components/ui'
import { useStudyGroups } from '../lib/useStudyGroups'

export default function MyStudyGroups() {
  const { groups, error, reload } = useStudyGroups()

  if (error) {
    return (
      <div>
        <Notice kind="error">{error}</Notice>
        <button type="button" className={btnCls} onClick={reload}>
          Try again
        </button>
      </div>
    )
  }

  if (!groups) return <Loading label="Loading your study groups…" />

  const organized = groups.filter((g) => g.is_organizer)
  const participating = groups.filter((g) => g.is_member && !g.is_organizer)

  return (
    <div>
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200/75 pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
            Collaborative Learning
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-navy-950 sm:text-3xl">
            My Study Groups
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Study groups you organize or have joined as a participant.
          </p>
        </div>
        <Link
          to="/study-groups/create"
          className="inline-flex items-center gap-1.5 self-start rounded-full bg-navy-950 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-navy-800 sm:self-auto"
        >
          <Plus size={14} />
          Create Study Group
        </Link>
      </div>

      {/* Groups organized by student */}
      <section className="mt-7">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold tracking-tight text-navy-950">
            Groups You Organize
          </h2>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-navy-950">
            {organized.length}
          </span>
        </div>
        {organized.length === 0 ? (
          <div className="board-empty text-center">
            <h3>No organized sessions yet</h3>
            <p className="mx-auto">
              Start a focused study session for one of your modules and invite classmates.
            </p>
            <Link to="/study-groups/create" className="inline-flex items-center gap-1">
              Create your first group <ArrowRight size={14} />
            </Link>
          </div>
        ) : (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {organized.map((g) => (
              <GroupCard key={g.id} group={g} onChanged={reload} />
            ))}
          </ul>
        )}
      </section>

      {/* Groups joined by student */}
      <section className="mt-9">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold tracking-tight text-navy-950">
            Joined as Participant
          </h2>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-navy-950">
            {participating.length}
          </span>
        </div>
        {participating.length === 0 ? (
          <div className="board-empty text-center">
            <h3>No joined peer study groups</h3>
            <p className="mx-auto">
              Browse upcoming sessions across courses and reserve a seat.
            </p>
            <Link to="/study-groups" className="inline-flex items-center gap-1">
              Discover active groups <ArrowRight size={14} />
            </Link>
          </div>
        ) : (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {participating.map((g) => (
              <GroupCard key={g.id} group={g} onChanged={reload} />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

