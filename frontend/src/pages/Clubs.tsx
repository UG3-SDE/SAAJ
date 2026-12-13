import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Plus, RotateCcw, Search, X } from 'lucide-react'
import { Loading } from '../components/ProtectedRoute'
import ProposeClubModal from '../components/ProposeClubModal'
import { ClubCard } from '../components/clubs'
import { Notice, btnCls } from '../components/ui'
import {
  filterActiveClubs,
  getDiscoveryCategories,
  useActiveClubs,
} from '../lib/useClubs'

export default function Clubs() {
  const { clubs, error, reload } = useActiveClubs()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [proposeOpen, setProposeOpen] = useState(false)

  const activeClubs = clubs ? clubs.filter((c) => !c.archived_at) : []
  const categories = getDiscoveryCategories(activeClubs)
  const shown = filterActiveClubs(activeClubs, search, category)
  const joinedCount = activeClubs.filter((c) => c.is_member).length
  const hasActiveFilters = search.trim() !== '' || category !== ''

  function resetFilters() {
    setSearch('')
    setCategory('')
  }

  return (
    <div className="campus-board space-y-5">
      <section className="campus-welcome">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.08] px-3 py-1 text-[11px] font-semibold uppercase tracking-[.14em] text-white/90">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.85)]" />
              Student Communities · UKH
            </p>
            <h1 className="my-4 text-3xl font-semibold tracking-[-.04em] sm:text-4xl lg:text-[46px] lg:leading-[1.08]">
              Clubs
            </h1>
            <p className="max-w-xl text-sm text-white/80 sm:text-[15px]">
              Discover active UKH student clubs, explore categories, and join communities to follow
              announcements.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5 text-sm font-semibold">
              <button
                type="button"
                onClick={() => setProposeOpen(true)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-white px-5 py-2.5 text-navy-950 shadow-[0_10px_28px_-8px_rgba(255,255,255,0.45)] transition hover:bg-slate-50 active:scale-[0.98]"
              >
                <Plus size={16} />
                Propose a club
              </button>
              <Link
                to="/my-clubs"
                className="glass-pill inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-white transition hover:bg-white/15 active:scale-[0.98]"
              >
                My clubs <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          {clubs && !error && (
            <div className="glass-pill grid grid-cols-3 divide-x divide-white/15 rounded-2xl px-1 py-3 text-center sm:min-w-[300px] lg:mb-1">
              <div className="px-3.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-[.12em] text-white/65">
                  Active
                </p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">
                  {activeClubs.length}
                </p>
              </div>
              <div className="px-3.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-[.12em] text-white/65">
                  Joined
                </p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">
                  {joinedCount}
                </p>
              </div>
              <div className="px-3.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-[.12em] text-white/65">
                  Categories
                </p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">
                  {categories.length}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {error ? (
        <div className="board-panel">
          <Notice kind="error">{error}</Notice>
          <button type="button" className={btnCls} onClick={reload}>
            Try again
          </button>
        </div>
      ) : !clubs ? (
        <div className="board-panel">
          <Loading label="Loading clubs…" />
        </div>
      ) : (
        <>
          <form
            role="search"
            aria-label="Filter active clubs"
            onSubmit={(e) => e.preventDefault()}
            className="glass-surface space-y-3.5 rounded-3xl p-4 sm:p-5"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <label htmlFor="search" className="sr-only">
                  Search by name or category
                </label>
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="search"
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search clubs by name or category…"
                  className="min-h-[42px] sm:min-h-[38px] w-full rounded-full border border-slate-200/90 bg-white/95 py-2 pl-10 pr-9 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs transition hover:border-slate-300 focus:border-brand-600 focus:bg-white focus:outline-none focus:ring-3 focus:ring-brand-500/15"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="category"
                    className="text-xs font-semibold text-slate-600 whitespace-nowrap"
                  >
                    Category
                  </label>
                  <select
                    id="category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="min-h-[40px] sm:min-h-[36px] cursor-pointer rounded-full border border-slate-200/90 bg-white/95 px-3.5 py-1.5 text-base sm:text-xs font-semibold text-navy-950 shadow-2xs transition hover:border-slate-300 focus:border-brand-600 focus:bg-white focus:outline-none focus:ring-3 focus:ring-brand-500/15"
                  >
                    <option value="">All categories</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <span
                  aria-live="polite"
                  className="inline-flex items-center rounded-full border border-slate-200/80 bg-slate-100/80 px-3 py-1.5 font-mono text-[11px] font-semibold tabular-nums text-slate-600"
                >
                  {shown.length} {shown.length === 1 ? 'active club' : 'active clubs'}
                </span>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex min-h-[36px] sm:min-h-[32px] cursor-pointer items-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-3 py-1.5 text-xs font-semibold text-navy-950 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset filters
                  </button>
                )}
              </div>
            </div>

            {categories.length > 0 && (
              <div
                role="group"
                aria-label="Filter by category"
                className="flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-3.5"
              >
                <button
                  type="button"
                  aria-pressed={category === ''}
                  onClick={() => setCategory('')}
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    category === ''
                      ? 'bg-navy-950 text-white shadow-sm'
                      : 'border border-slate-200/85 bg-white/80 text-slate-600 hover:bg-white hover:text-navy-950'
                  }`}
                >
                  All
                </button>
                {categories.map((c) => {
                  const active = category === c
                  return (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCategory(active ? '' : c)}
                      className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-navy-950 text-white shadow-sm'
                          : 'border border-slate-200/85 bg-white/80 text-slate-600 hover:bg-white hover:text-navy-950'
                      }`}
                    >
                      {c}
                    </button>
                  )
                })}
              </div>
            )}
          </form>

          {activeClubs.length === 0 ? (
            <div className="board-panel">
              <div className="board-empty mt-0 text-center">
                <h2 className="text-base font-semibold text-navy-950">No active clubs available</h2>
                <p className="mx-auto mt-1.5 text-sm text-slate-600">
                  No active clubs exist in the directory yet. Check back once an administrator
                  publishes clubs.
                </p>
              </div>
            </div>
          ) : shown.length === 0 ? (
            <div className="board-panel">
              <div className="board-empty mt-0 text-center">
                <h2 className="text-base font-semibold text-navy-950">
                  No clubs match your search.
                </h2>
                <p className="mx-auto mt-1.5 text-sm text-slate-600">
                  Try changing your search or category, or reset all filters to view the active
                  directory.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-navy-950 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-navy-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Reset filters
                </button>
              </div>
            </div>
          ) : (
            <ul
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
              aria-label="Club list"
            >
              {shown.map((c) => (
                <ClubCard key={c.id} club={c} onChanged={reload} />
              ))}
            </ul>
          )}
        </>
      )}

      <ProposeClubModal open={proposeOpen} onClose={() => setProposeOpen(false)} />
    </div>
  )
}
