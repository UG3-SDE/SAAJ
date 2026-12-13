import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loading } from '../components/ProtectedRoute'
import MyDay from '../components/academic-calendar/MyDay'
import { formatTimeOfDayGreeting } from '../lib/academic-calendar'
import { GroupJoinLeaveButton } from '../components/studyGroups'
import { Notice } from '../components/ui'
import { useAuth } from '../lib/auth'
import type { Club, DashboardAnnouncement } from '../lib/clubs'
import { useMyProfile } from '../lib/profile'
import { fetchStudentDashboard, type StudyGroup } from '../lib/studyGroups'
import { ArrowRight, CalendarDays, Landmark, Megaphone, Plus, ChevronRight } from 'lucide-react'
import { TIMEZONE, formatBaghdad } from '../lib/time'

export default function Dashboard() {
  const { user } = useAuth()
  const { profile, loading: profileLoading } = useMyProfile(user?.id || '')
  const [clubs, setClubs] = useState<Club[]>([])
  const [groups, setGroups] = useState<StudyGroup[]>([])
  const [announcements, setAnnouncements] = useState<DashboardAnnouncement[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const dashGenRef = useRef(0)

  // Clear stale account data immediately when switching accounts
  useEffect(() => {
    dashGenRef.current += 1
    setClubs([])
    setGroups([])
    setAnnouncements([])
    setError('')
    setLoading(Boolean(user?.id))
  }, [user?.id])

  const loadDashboard = useCallback(async (signal?: AbortSignal) => {
    if (!user?.id) {
      setLoading(false)
      return
    }
    const gen = ++dashGenRef.current
    setLoading(true)
    setError('')
    try {
      const overview = await fetchStudentDashboard(4, signal)
      if (signal?.aborted || gen !== dashGenRef.current) return
      setClubs(overview.clubs.filter((c) => c.is_member))
      setGroups(overview.upcomingGroups)
      setAnnouncements(overview.announcements)
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      if (!signal?.aborted && gen === dashGenRef.current) {
        setError('Some campus information could not be loaded.')
      }
    } finally {
      if (!signal?.aborted && gen === dashGenRef.current) {
        setLoading(false)
      }
    }
  }, [user?.id])

  useEffect(() => {
    const controller = new AbortController()
    loadDashboard(controller.signal)
    return () => controller.abort()
  }, [loadDashboard])

  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])

  const upcoming = groups
    .filter(
      (g) =>
        (g.is_member || g.is_organizer) &&
        g.status === 'scheduled' &&
        Date.parse(g.meeting_at) > now,
    )
    .sort((a, b) => Date.parse(a.meeting_at) - Date.parse(b.meeting_at))
  const date = new Intl.DateTimeFormat('en-GB', { timeZone: TIMEZONE, dateStyle: 'full' })
  const greeting = formatTimeOfDayGreeting(now)
  const firstName = (profile?.display_name || user?.displayName)?.trim().split(/\s+/)[0]

  return (
    <div className="campus-board">
      <section className="campus-welcome">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.08] px-3 py-1 text-[11px] font-semibold uppercase tracking-[.14em] text-white/90">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
              Erbil · {date.format(now)}
            </p>
            <h1 className="my-4 text-4xl font-semibold tracking-[-.04em] sm:text-5xl lg:text-[54px] lg:leading-[1.05]">
              {greeting}
              {firstName ? ', ' + firstName : ''}
            </h1>
            <p className="max-w-xl text-sm text-white/80 sm:text-[15px]">
              Here&apos;s your day at UKH — lectures, study sessions, and campus updates in one place.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5 text-sm font-semibold">
              <Link
                to="/study-groups/create"
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-navy-950 shadow-[0_10px_28px_-8px_rgba(255,255,255,0.45)] transition hover:bg-slate-50 active:scale-[0.98]"
              >
                <Plus size={16} />
                Create study group
              </Link>
              <Link
                to="/schedules"
                className="glass-pill inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-white transition hover:bg-white/15 active:scale-[0.98]"
              >
                <CalendarDays size={15} />
                Lecture timetable
              </Link>
              <Link
                to="/clubs"
                className="glass-pill inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-white transition hover:bg-white/15 active:scale-[0.98]"
              >
                Discover clubs <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          {!loading && !profileLoading && !error && (
            <div className="glass-pill grid grid-cols-3 divide-x divide-white/15 rounded-2xl px-1 py-3 text-center sm:min-w-[300px] lg:mb-1">
              <div className="px-3.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-[.12em] text-white/65">
                  Sessions
                </p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">
                  {upcoming.length}
                </p>
              </div>
              <div className="px-3.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-[.12em] text-white/65">
                  Clubs
                </p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">
                  {clubs.length}
                </p>
              </div>
              <div className="px-3.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-[.12em] text-white/65">
                  Updates
                </p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">
                  {announcements.length}
                </p>
              </div>
            </div>
          )}
        </div>
      </section>
      {loading || profileLoading ? (
        <div className="board-panel">
          <Loading label="Loading your campus…" />
        </div>
      ) : error ? (
        <div className="board-panel">
          <Notice kind="error">{error}</Notice>
          <button className="mt-4 cursor-pointer underline" onClick={() => loadDashboard()}>
            Try again
          </button>
        </div>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[1.25fr_1fr]">
          <div className="grid min-w-0 gap-5">
            <MyDay userId={user?.id || ''} nowMs={now} />
            <section className="board-panel">
              <div className="board-title">
                <CalendarDays />
                <h2>Upcoming sessions</h2>
                <Link to="/my-study-groups">
                  My groups <ArrowRight />
                </Link>
              </div>
              {upcoming.length === 0 ? (
                <div className="board-empty">
                  <h3>Your schedule is clear</h3>
                  <p>
                    Join a study group or start a session with classmates. Your next meeting will
                    appear here.
                  </p>
                  <Link to="/study-groups">
                    Find a study group <ArrowRight size={16} />
                  </Link>
                </div>
              ) : (
                <>
                  <p className="mt-3 text-xs text-slate-600">All times in Erbil (Asia/Baghdad)</p>
                  <ul>
                    {upcoming.map((g) => {
                      const meeting = new Date(g.meeting_at)
                      return (
                        <li key={g.id} className="board-row">
                          <time
                            dateTime={g.meeting_at}
                            className="flex w-13 shrink-0 flex-col items-center overflow-hidden rounded-xl border border-navy-950/15 bg-white text-center shadow-2xs"
                          >
                            <span className="w-full bg-navy-950 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/90">
                              {meeting.toLocaleString('en-GB', {
                                month: 'short',
                                timeZone: TIMEZONE,
                              })}
                            </span>
                            <strong className="py-1 font-mono text-lg font-bold tabular-nums text-navy-950">
                              {meeting.toLocaleString('en-GB', {
                                day: 'numeric',
                                timeZone: TIMEZONE,
                              })}
                            </strong>
                          </time>
                          <div className="min-w-0 flex-1">
                            <Link
                              className="font-semibold text-navy-950 transition hover:text-brand-700"
                              to={'/study-groups/' + g.id}
                            >
                              {g.title}
                            </Link>
                            <p className="mt-0.5 text-xs text-slate-600 sm:text-[13px]">
                              <span className="font-mono tabular-nums text-slate-700">
                                {meeting.toLocaleTimeString('en-GB', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  timeZone: TIMEZONE,
                                })}
                              </span>{' '}
                              (Asia/Baghdad) · {g.location}
                            </p>
                          </div>
                          <GroupJoinLeaveButton group={g} onChanged={loadDashboard} />
                        </li>
                      )
                    })}
                  </ul>
                </>
              )}
            </section>
            <section className="board-panel">
              <div className="board-title">
                <Landmark />
                <h2>My clubs</h2>
                <Link to="/my-clubs">
                  View all <ArrowRight />
                </Link>
              </div>
              {clubs.length === 0 ? (
                <div className="board-empty">
                  <h3>Find your community</h3>
                  <p>Explore student clubs and join the ones that share your interests.</p>
                  <Link to="/clubs">
                    Browse clubs <ArrowRight size={16} />
                  </Link>
                </div>
              ) : (
                clubs.map((c) => (
                  <Link
                    key={c.id}
                    className="board-row group hover:text-brand-700"
                    to={'/clubs/' + c.id}
                  >
                    <div
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-navy-950/10 bg-navy-950/[0.04] font-semibold text-navy-950 transition group-hover:bg-navy-950 group-hover:text-white"
                    >
                      {c.name.trim().charAt(0).toUpperCase() || 'C'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <strong className="block truncate text-sm font-semibold text-navy-950 group-hover:text-brand-700">
                        {c.name}
                      </strong>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {c.category} ·{' '}
                        <span className="tabular-nums">
                          {c.member_count} {c.member_count === 1 ? 'member' : 'members'}
                        </span>
                      </p>
                    </div>
                    <ChevronRight
                      size={17}
                      className="shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-700"
                    />
                  </Link>
                ))
              )}
            </section>
          </div>
          <section className="board-panel">
            <div className="board-title">
              <Megaphone />
              <h2>Club announcements</h2>
            </div>
            {announcements.length === 0 ? (
              <div className="board-empty">
                <h3>No announcements yet</h3>
                <p>When a club you belong to posts an update, you’ll see it here.</p>
              </div>
            ) : (
              announcements.map((a) => (
                <article
                  key={a.id}
                  className="border-b border-slate-200/75 py-5 last:border-0 last:pb-0"
                >
                  <Link
                    className="inline-flex items-center rounded-full border border-brand-200/80 bg-brand-50/70 px-2.5 py-0.5 text-[11px] font-semibold text-brand-800 transition hover:bg-brand-100/80"
                    to={'/clubs/' + a.club_id}
                  >
                    {a.club_name}
                  </Link>
                  <h3 className="mt-2.5 text-[16.5px] font-semibold tracking-tight text-navy-950">
                    {a.title}
                  </h3>
                  <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
                    {a.body}
                  </p>
                  <p className="mt-3 text-xs text-slate-500">
                    {a.author_id ? (
                      <Link
                        to={`/profiles/${a.author_id}`}
                        className="font-medium text-slate-700 hover:text-brand-700 hover:underline"
                      >
                        {a.author_name}
                      </Link>
                    ) : (
                      a.author_name
                    )}{' '}
                    · <span className="tabular-nums">{formatBaghdad(a.created_at)}</span>
                  </p>
                </article>
              ))
            )}
          </section>
        </div>
      )}
    </div>
  )
}
