import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Loading } from '../components/ProtectedRoute'
import { GroupCard } from '../components/studyGroups'
import { Notice, btnCls, inputCls } from '../components/ui'
import { filterStudyGroups } from '../lib/studyGroups'
import { useStudyGroups } from '../lib/useStudyGroups'

export default function StudyGroups() {
  const { groups, error, reload } = useStudyGroups()
  const [tab, setTab] = useState<'upcoming' | 'past' | 'cancelled'>('upcoming')
  const [search, setSearch] = useState('')
  const [topic, setTopic] = useState('')
  const [clubFilter, setClubFilter] = useState('')
  const [availability, setAvailability] = useState<'all' | 'available' | 'full'>('all')

  if (error) {
    return (
      <div>
        <Notice kind="error">{error}</Notice>
        <button className={btnCls} onClick={reload}>Try again</button>
      </div>
    )
  }

  if (!groups) return <Loading label="Loading study groups…" />

  const topics = [...new Set(groups.map((g) => g.topic))].sort()
  const clubs = [...new Set(groups.filter((g) => g.club_name).map((g) => ({ id: g.club_id!, name: g.club_name! })))]
    .filter((c, idx, arr) => arr.findIndex((x) => x.id === c.id) === idx)

  const filtered = filterStudyGroups(groups, {
    tab,
    search,
    topic: topic || undefined,
    clubId: clubFilter || undefined,
    availability: availability !== 'all' ? availability : undefined,
  })

  return (
    <div>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Study Groups</h1>
          <p className="mt-1 text-sm text-slate-600">
            Collaborate on course material, review for exams, and study together.
          </p>
        </div>
        <Link to="/study-groups/create" className={btnCls}>
          + Create Study Group
        </Link>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex border-b border-slate-200 text-sm font-medium">
        <button
          onClick={() => setTab('upcoming')}
          className={`border-b-2 px-4 py-2 ${
            tab === 'upcoming'
              ? 'border-brand-600 text-brand-600'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Upcoming
        </button>
        <button
          onClick={() => setTab('past')}
          className={`border-b-2 px-4 py-2 ${
            tab === 'past'
              ? 'border-brand-600 text-brand-600'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Past Sessions
        </button>
        <button
          onClick={() => setTab('cancelled')}
          className={`border-b-2 px-4 py-2 ${
            tab === 'cancelled'
              ? 'border-brand-600 text-brand-600'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Cancelled
        </button>
      </div>

      {/* Search & Filters */}
      <form role="search" onSubmit={(e) => e.preventDefault()} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="search" className="block text-xs font-semibold text-slate-700">Search</label>
          <input
            id="search"
            type="search"
            placeholder="Search by title or topic…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={inputCls}
          />
        </div>

        <div>
          <label htmlFor="topic" className="block text-xs font-semibold text-slate-700">Course / Topic</label>
          <select id="topic" value={topic} onChange={(e) => setTopic(e.target.value)} className={inputCls}>
            <option value="">All Topics</option>
            {topics.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="club" className="block text-xs font-semibold text-slate-700">Club Association</label>
          <select id="club" value={clubFilter} onChange={(e) => setClubFilter(e.target.value)} className={inputCls}>
            <option value="">All Groups</option>
            <option value="independent">Independent Only</option>
            {clubs.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        {tab === 'upcoming' && (
          <div>
            <label htmlFor="availability" className="block text-xs font-semibold text-slate-700">Availability</label>
            <select
              id="availability"
              value={availability}
              onChange={(e) => setAvailability(e.target.value as any)}
              className={inputCls}
            >
              <option value="all">All Spaces</option>
              <option value="available">Spaces Available</option>
              <option value="full">Full Only</option>
            </select>
          </div>
        )}
      </form>

      {/* Grid listing */}
      {filtered.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="text-slate-700 font-medium">No study groups found in this view.</p>
          <p className="mt-1 text-sm text-slate-500">
            {tab === 'upcoming'
              ? 'Be the first to start a study group for your course!'
              : 'No sessions recorded under this filter.'}
          </p>
          {tab === 'upcoming' && (
            <Link to="/study-groups/create" className={`${btnCls} mt-4 inline-block`}>
              Create a group
            </Link>
          )}
        </div>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Study groups list">
          {filtered.map((g) => (
            <GroupCard key={g.id} group={g} onChanged={reload} />
          ))}
        </ul>
      )}
    </div>
  )
}

