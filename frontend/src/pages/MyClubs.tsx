import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Loading } from '../components/ProtectedRoute'
import { ClubCard } from '../components/clubs'
import { Notice, btnCls } from '../components/ui'
import { useClubs } from '../lib/useClubs'

export default function MyClubs() {
  const { clubs, error, reload } = useClubs()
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
  if (!clubs) return <Loading label="Loading your clubs…" />
  const mine = clubs.filter((c) => c.is_member)

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/75 pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
            Student Communities
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-navy-950 sm:text-3xl">
            My clubs
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Clubs you belong to or lead across UKH.
          </p>
        </div>
        <Link
          to="/clubs"
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-4 py-2 text-xs font-semibold text-navy-950 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50"
        >
          Browse all clubs
          <ArrowRight size={14} />
        </Link>
      </div>

      {mine.length === 0 ? (
        <div className="board-empty text-center">
          <h3>You haven&apos;t joined any clubs yet</h3>
          <p className="mx-auto">
            Explore student clubs across UKH and join communities that match your interests.
          </p>
          <Link to="/clubs" className="inline-flex items-center gap-1">
            Browse clubs <ArrowRight size={14} />
          </Link>
        </div>
      ) : (
        <ul
          className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          aria-label="Clubs you belong to"
        >
          {mine.map((c) => (
            <ClubCard key={c.id} club={c} onChanged={reload} />
          ))}
        </ul>
      )}
    </div>
  )
}
