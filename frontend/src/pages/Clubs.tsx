import { useState } from 'react'
import { Plus, RotateCcw, Search } from 'lucide-react'
import { Loading } from '../components/ProtectedRoute'
import ProposeClubModal from '../components/ProposeClubModal'
import { ClubCard } from '../components/clubs'
import { Notice, btnCls, inputCls, secondaryBtnCls } from '../components/ui'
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

  if (!clubs) return <Loading label="Loading clubs…" />

  const activeClubs = clubs.filter((c) => !c.archived_at)
  const categories = getDiscoveryCategories(activeClubs)
  const shown = filterActiveClubs(activeClubs, search, category)
  const hasActiveFilters = search.trim() !== '' || category !== ''

  function resetFilters() {
    setSearch('')
    setCategory('')
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-navy-950">Clubs</h1>
          <p className="mt-1 text-sm text-slate-600">
            Discover active UKH student clubs, explore categories, and join communities to follow
            announcements.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs font-medium text-slate-500" aria-live="polite">
            {shown.length} {shown.length === 1 ? 'active club' : 'active clubs'}
          </p>
          <button
            type="button"
            onClick={() => setProposeOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-brand-700"
          >
            <Plus size={14} />
            Propose a club
          </button>
        </div>
      </div>

      <form
        role="search"
        aria-label="Filter active clubs"
        onSubmit={(e) => e.preventDefault()}
        className="mt-5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
      >
        <div className="grid gap-3 sm:grid-cols-[1fr_220px_auto] sm:items-end">
          <div>
            <label htmlFor="search" className="mb-1.5 block text-xs font-medium text-slate-700">
              Search by name or category
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="e.g. Movie, Engineering, Sports…"
                className={`${inputCls} pl-9`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="category" className="mb-1.5 block text-xs font-medium text-slate-700">
              Category
            </label>
            <select
              id="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={inputCls}
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className={`${secondaryBtnCls} py-2`}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset filters
            </button>
          )}
        </div>
      </form>

      {activeClubs.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <h2 className="text-base font-semibold text-navy-950">No active clubs available</h2>
          <p className="mt-1.5 text-sm text-slate-600">
            No active clubs exist in the directory yet. Check back once an administrator publishes
            clubs.
          </p>
        </div>
      ) : shown.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <h2 className="text-base font-semibold text-navy-950">No clubs match your search.</h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Try changing your search or category, or reset all filters to view the active directory.
          </p>
          <button type="button" onClick={resetFilters} className={`${btnCls} mt-4`}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset filters
          </button>
        </div>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Club list">
          {shown.map((c) => (
            <ClubCard key={c.id} club={c} onChanged={reload} />
          ))}
        </ul>
      )}
      <ProposeClubModal open={proposeOpen} onClose={() => setProposeOpen(false)} />
    </div>
  )
}
