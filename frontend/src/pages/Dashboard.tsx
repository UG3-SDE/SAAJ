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
        <p className="text-xs font-semibold uppercase tracking-[.14em]">
          Erbil · {date.format(now)}
        </p>
        <h1 className="my-4 text-4xl font-semibold tracking-[-.045em] sm:text-5xl lg:text-6xl">
          {greeting}
          {firstName ? ', ' + firstName : ''}
        </h1>
        <p className="text-sm text-white/80">Here&apos;s your day at UKH.</p>
        <div className="mt-6 flex flex-wrap gap-2 text-sm font-semibold">
          <Link
            to="/study-groups/create"
            className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-navy-950 hover:bg-slate-100"
          >
            <Plus size={17} />
            Create study group
          </Link>
          <Link
            to="/schedules"
            className="glass-pill inline-flex items-center gap-2 rounded-full px-5 py-3 hover:bg-black/50"
          >
            <CalendarDays size={16} />
            Lecture timetable
          </Link>
          <Link
            to="/clubs"
            className="glass-pill inline-flex items-center gap-2 rounded-full px-5 py-3 hover:bg-black/50"
          >
            Discover clubs <ArrowRight size={16} />
          </Link>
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
                            className="flex w-14 shrink-0 flex-col items-center rounded-2xl bg-navy-900 py-2 text-xs uppercase text-white"
                          >
                            {meeting.toLocaleString('en-GB', {
                              month: 'short',
                              timeZone: TIMEZONE,
                            })}
                            <strong className="text-xl">
                              {meeting.toLocaleString('en-GB', {
                                day: 'numeric',
                                timeZone: TIMEZONE,
                              })}
                            </strong>
                          </time>
                          <div className="min-w-0 flex-1">
                            <Link
                              className="font-semibold hover:underline"
                              to={'/study-groups/' + g.id}
                            >
                              {g.title}
                            </Link>
                            <p className="mt-1 text-sm text-slate-600">
                              {meeting.toLocaleTimeString('en-GB', {
                                hour: '2-digit',
                                minute: '2-digit',
                                timeZone: TIMEZONE,
                              })}{' '}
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
                  <Link key={c.id} className="board-row hover:text-brand-700" to={'/clubs/' + c.id}>
                    <div className="flex-1">
                      <strong>{c.name}</strong>
                      <p className="text-sm text-slate-600">
                        {c.category} · {c.member_count}{' '}
                        {c.member_count === 1 ? 'member' : 'members'}
                      </p>
                    </div>
                    <ChevronRight size={18} />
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
                  className="border-b border-slate-200 py-5 last:border-0 last:pb-0"
                >
                  <Link
                    className="text-sm font-semibold text-brand-700 hover:underline"
                    to={'/clubs/' + a.club_id}
                  >
                    {a.club_name}
                  </Link>
                  <h3 className="mt-2 text-lg font-semibold">{a.title}</h3>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                    {a.body}
                  </p>
                  <p className="mt-3 text-xs text-slate-600">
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
                    · {formatBaghdad(a.created_at)}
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
