import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Plus, RotateCcw, Search, X } from 'lucide-react'
import { Loading } from '../components/ProtectedRoute'
import { GroupCard } from '../components/studyGroups'
import { Notice, btnCls } from '../components/ui'
import { filterStudyGroups } from '../lib/studyGroups'
import { useStudyGroups } from '../lib/useStudyGroups'

const TABS: { id: 'upcoming' | 'past' | 'cancelled'; label: string }[] = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'past', label: 'Past Sessions' },
  { id: 'cancelled', label: 'Cancelled' },
]

export default function StudyGroups() {
  const { groups, error, reload } = useStudyGroups()
  const [tab, setTab] = useState<'upcoming' | 'past' | 'cancelled'>('upcoming')
  const [search, setSearch] = useState('')
  const [topic, setTopic] = useState('')
  const [clubFilter, setClubFilter] = useState('')
  const [availability, setAvailability] = useState<'all' | 'available' | 'full'>('all')

  const allGroups = groups ?? []
  const topics = [...new Set(allGroups.map((g) => g.topic))].sort()
  const clubs = [
    ...new Set(allGroups.filter((g) => g.club_name).map((g) => ({ id: g.club_id!, name: g.club_name! }))),
  ].filter((c, idx, arr) => arr.findIndex((x) => x.id === c.id) === idx)

  const upcomingGroups = filterStudyGroups(allGroups, { tab: 'upcoming' })
  const openCount = upcomingGroups.filter((g) => g.member_count < g.capacity).length
  const joinedCount = upcomingGroups.filter((g) => g.is_member || g.is_organizer).length

  const filtered = filterStudyGroups(allGroups, {
    tab,
    search,
    topic: topic || undefined,
    clubId: clubFilter || undefined,
    availability: availability !== 'all' ? availability : undefined,
  })

  const hasActiveFilters =
    search.trim() !== '' || topic !== '' || clubFilter !== '' || (tab === 'upcoming' && availability !== 'all')

  function resetFilters() {
    setSearch('')
    setTopic('')
    setClubFilter('')
    setAvailability('all')
  }

  return (
    <div className="campus-board space-y-5">
      <section className="campus-welcome">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.08] px-3 py-1 text-[11px] font-semibold uppercase tracking-[.14em] text-white/90">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.85)]" />
              Collaborative Learning · UKH
            </p>
            <h1 className="my-4 text-3xl font-semibold tracking-[-.04em] sm:text-4xl lg:text-[46px] lg:leading-[1.08]">
              Study Groups
            </h1>
            <p className="max-w-xl text-sm text-white/80 sm:text-[15px]">
              Collaborate on course material, review for exams, and study together.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5 text-sm font-semibold">
              <Link
                to="/study-groups/create"
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-navy-950 shadow-[0_10px_28px_-8px_rgba(255,255,255,0.45)] transition hover:bg-slate-50 active:scale-[0.98]"
              >
                <Plus size={16} />
                Create Study Group
              </Link>
              <Link
                to="/my-study-groups"
                className="glass-pill inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-white transition hover:bg-white/15 active:scale-[0.98]"
              >
                My study groups <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          {groups && !error && (
            <div className="glass-pill grid grid-cols-3 divide-x divide-white/15 rounded-2xl px-1 py-3 text-center sm:min-w-[300px] lg:mb-1">
              <div className="px-3.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-[.12em] text-white/65">
                  Upcoming
                </p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">
                  {upcomingGroups.length}
                </p>
              </div>
              <div className="px-3.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-[.12em] text-white/65">
                  Open
                </p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">
                  {openCount}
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
      ) : !groups ? (
        <div className="board-panel">
          <Loading label="Loading study groups…" />
        </div>
      ) : (
        <>
          <div className="glass-surface space-y-4 rounded-3xl p-4 sm:p-5">
            {/* Segmented tabs + live count */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Study group status"
                className="inline-flex max-w-full overflow-x-auto rounded-full border border-slate-200/90 bg-slate-100/80 p-1 shadow-inner"
              >
                {TABS.map((t) => {
                  const active = tab === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setTab(t.id)}
                      className={`shrink-0 whitespace-nowrap cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-navy-950 text-white shadow-sm'
                          : 'text-slate-600 hover:text-navy-950'
                      }`}
                    >
                      {t.label}
                    </button>
                  )
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  aria-live="polite"
                  className="inline-flex items-center rounded-full border border-slate-200/80 bg-slate-100/80 px-3 py-1.5 font-mono text-[11px] font-semibold tabular-nums text-slate-600"
                >
                  {filtered.length} {filtered.length === 1 ? 'session' : 'sessions'}
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex min-h-[34px] sm:min-h-[30px] cursor-pointer items-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-3 py-1 text-xs font-semibold text-navy-950 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Search & Filters */}
            <form
              role="search"
              onSubmit={(e) => e.preventDefault()}
              className={`grid gap-3 border-t border-slate-200/70 pt-4 sm:grid-cols-2 ${
                tab === 'upcoming' ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
              }`}
            >
              <div>
                <label
                  htmlFor="search"
                  className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500"
                >
                  Search
                </label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="search"
                    type="search"
                    placeholder="Title or topic…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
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
              </div>

              <div>
                <label
                  htmlFor="topic"
                  className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500"
                >
                  Course / Topic
                </label>
                <select
                  id="topic"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="min-h-[42px] sm:min-h-[38px] w-full cursor-pointer rounded-full border border-slate-200/90 bg-white/95 px-3.5 py-2 text-base sm:text-sm font-medium text-navy-950 shadow-2xs transition hover:border-slate-300 focus:border-brand-600 focus:bg-white focus:outline-none focus:ring-3 focus:ring-brand-500/15"
                >
                  <option value="">All Topics</option>
                  {topics.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="club"
                  className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500"
                >
                  Club Association
                </label>
                <select
                  id="club"
                  value={clubFilter}
                  onChange={(e) => setClubFilter(e.target.value)}
                  className="min-h-[42px] sm:min-h-[38px] w-full cursor-pointer rounded-full border border-slate-200/90 bg-white/95 px-3.5 py-2 text-base sm:text-sm font-medium text-navy-950 shadow-2xs transition hover:border-slate-300 focus:border-brand-600 focus:bg-white focus:outline-none focus:ring-3 focus:ring-brand-500/15"
                >
                  <option value="">All Groups</option>
                  <option value="independent">Independent Only</option>
                  {clubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {tab === 'upcoming' && (
                <div>
                  <label
                    htmlFor="availability"
                    className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500"
                  >
                    Availability
                  </label>
                  <select
                    id="availability"
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value as 'all' | 'available' | 'full')}
                    className="min-h-[42px] sm:min-h-[38px] w-full cursor-pointer rounded-full border border-slate-200/90 bg-white/95 px-3.5 py-2 text-base sm:text-sm font-medium text-navy-950 shadow-2xs transition hover:border-slate-300 focus:border-brand-600 focus:bg-white focus:outline-none focus:ring-3 focus:ring-brand-500/15"
                  >
                    <option value="all">All Spaces</option>
                    <option value="available">Spaces Available</option>
                    <option value="full">Full Only</option>
                  </select>
                </div>
              )}
            </form>
          </div>

          {/* Grid listing */}
          {filtered.length === 0 ? (
            <div className="board-panel">
              <div className="board-empty mt-0 text-center">
                <h2 className="text-base font-semibold text-navy-950">
                  No study groups found in this view.
                </h2>
                <p className="mx-auto mt-1.5 text-sm text-slate-600">
                  {tab === 'upcoming'
                    ? 'Be the first to start a study group for your course!'
                    : 'No sessions recorded under this filter.'}
                </p>
                {tab === 'upcoming' && (
                  <Link
                    to="/study-groups/create"
                    className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-navy-950 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-navy-800"
                  >
                    <Plus size={14} />
                    Create a group
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <ul
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
              aria-label="Study groups list"
            >
              {filtered.map((g) => (
                <GroupCard key={g.id} group={g} onChanged={reload} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

