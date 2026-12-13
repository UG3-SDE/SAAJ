import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, AlertTriangle, Clock, MapPin } from 'lucide-react'
import { Notice } from '../ui'
import { extractErrorMessage } from '../../lib/api'
import {
  DAY_LABELS,
  fetchAllSchedules,
  fetchScheduleMeta,
  fetchTimetablePreferences,
  findAmbiguousMultiSectionModules,
  loadSavedCohort,
  parseMinutes,
  resolveTeachingDayState,
  saveCohort,
  type AmbiguousCourseGroup,
  type LectureSession,
  type SavedCohort,
  type TermConfig,
} from '../../lib/schedules'

interface TodaysLecturesCardProps {
  userId: string
  nowMs: number
}

function currentBaghdadMinutes(ms: number): number {
  const baghdad = new Date(ms + 3 * 60 * 60 * 1000)
  return baghdad.getUTCHours() * 60 + baghdad.getUTCMinutes()
}

/**
 * Self-contained dashboard panel showing the authenticated student's actual personalized lectures
 * (enrolled courses + saved cohort scoping + electives + explicitly pinned sessions), respecting
 * configured semester boundaries and verified holidays. Isolated per account and resilient to
 * stale async responses and API failures.
 */
export default function TodaysLecturesCard({ userId, nowMs }: TodaysLecturesCardProps) {
  const requestGenRef = useRef(0)

  const [term, setTerm] = useState<TermConfig | null>(null)
  const [personalCohort, setPersonalCohort] = useState<SavedCohort | null>(() =>
    loadSavedCohort(userId),
  )
  const [sourceMode, setSourceMode] = useState<'personalized' | 'cohort-fallback' | 'none'>('none')
  const [outdatedPref, setOutdatedPref] = useState(false)
  const [truncated, setTruncated] = useState(false)
  const [ambiguousCourses, setAmbiguousCourses] = useState<AmbiguousCourseGroup[]>([])
  const [weeklySessions, setWeeklySessions] = useState<LectureSession[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  // Immediately clear prior account's lectures on account switch so stale data never flashes
  useEffect(() => {
    requestGenRef.current += 1
    setPersonalCohort(loadSavedCohort(userId))
    setWeeklySessions([])
    setAmbiguousCourses([])
    setSourceMode('none')
    setOutdatedPref(false)
    setTruncated(false)
    setError('')
    setLoading(Boolean(userId))
  }, [userId])

  const loadPersonalLectures = useCallback(
    async (signal?: AbortSignal) => {
      if (!userId) {
        setLoading(false)
        return
      }
      requestGenRef.current += 1
      const gen = requestGenRef.current
      setLoading(true)
      setError('')
      setTruncated(false)

      try {
        // Load term metadata for semester boundary & holiday awareness (non-fatal if absent)
        try {
          const meta = await fetchScheduleMeta(signal)
          if (!signal?.aborted && gen === requestGenRef.current) {
            setTerm(meta.term ?? null)
          }
        } catch (metaErr) {
          if (metaErr instanceof DOMException && metaErr.name === 'AbortError') return
        }

        // Load backend preferences (authoritative per account)
        let cohort: SavedCohort | null = loadSavedCohort(userId)
        try {
          const prefs = await fetchTimetablePreferences(signal)
          if (signal?.aborted || gen !== requestGenRef.current) return
          if (prefs.department) {
            cohort = { department: prefs.department, level: prefs.level, major: prefs.major }
            saveCohort(cohort, userId)
            setOutdatedPref(prefs.outdated)
          } else {
            cohort = null
            setOutdatedPref(false)
          }
        } catch (prefErr) {
          if (prefErr instanceof DOMException && prefErr.name === 'AbortError') return
        }
        if (signal?.aborted || gen !== requestGenRef.current) return
        setPersonalCohort(cohort)

        // 1. Always apply personalized My Courses logic first (enrolled courses + cohort + electives + pins)
        const mineRes = await fetchAllSchedules({ mine: true }, signal)
        if (signal?.aborted || gen !== requestGenRef.current) return

        const mineScheduled = mineRes.items.filter((s) => !s.byAppointment)
        if (mineScheduled.length > 0) {
          const ambiguous = mineRes.truncated ? [] : findAmbiguousMultiSectionModules(mineScheduled)
          const ambiguousCodes = new Set(ambiguous.map((a) => a.moduleCode.trim().toLowerCase()))
          const confirmed = mineScheduled.filter(
            (s) => !s.moduleCode || !ambiguousCodes.has(s.moduleCode.trim().toLowerCase()),
          )
          setAmbiguousCourses(ambiguous)
          setWeeklySessions(confirmed)
          setSourceMode('personalized')
          setTruncated(mineRes.truncated)
          return
        }

        setAmbiguousCourses([])

        // 2. Fallback to saved cohort only when the student has no enrolled courses or pins yet
        if (cohort) {
          const cohortRes = await fetchAllSchedules(
            {
              department: cohort.department,
              level: cohort.level,
              major: cohort.major,
            },
            signal,
          )
          if (signal?.aborted || gen !== requestGenRef.current) return
          setWeeklySessions(cohortRes.items.filter((s) => !s.byAppointment))
          setSourceMode('cohort-fallback')
          setTruncated(cohortRes.truncated)
          return
        }

        setWeeklySessions([])
        setSourceMode('none')
        setTruncated(mineRes.truncated)
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (!signal?.aborted && gen === requestGenRef.current) {
          setError(extractErrorMessage(err, 'Could not load today’s lectures.'))
        }
      } finally {
        if (!signal?.aborted && gen === requestGenRef.current) {
          setLoading(false)
        }
      }
    },
    [userId],
  )

  useEffect(() => {
    const controller = new AbortController()
    loadPersonalLectures(controller.signal)
    return () => controller.abort()
  }, [loadPersonalLectures])

  const dayState = useMemo(() => resolveTeachingDayState(nowMs, term), [nowMs, term])

  const todayLectures = useMemo(() => {
    if (dayState.status !== 'teaching' || !dayState.todayAcademicDay) return []
    return weeklySessions.filter((s) => s.day === dayState.todayAcademicDay)
  }, [weeklySessions, dayState])

  const nextDayLectures = useMemo(() => {
    if (!dayState.nextTeachingDay) return []
    return weeklySessions.filter((s) => s.day === dayState.nextTeachingDay).slice(0, 3)
  }, [weeklySessions, dayState])

  const nowBaghdadMin = currentBaghdadMinutes(nowMs)
  const inProgressId = todayLectures.find((s) => {
    const start = parseMinutes(s.startTime)
    const end = parseMinutes(s.endTime)
    return start !== null && end !== null && nowBaghdadMin >= start && nowBaghdadMin < end
  })?.id

  const nextUpcomingId = todayLectures.find((s) => {
    const start = parseMinutes(s.startTime)
    return s.id !== inProgressId && start !== null && start > nowBaghdadMin
  })?.id

  const allFinishedToday = todayLectures.length > 0 && !inProgressId && !nextUpcomingId

  const cohortLabel = personalCohort
    ? `${personalCohort.department}${personalCohort.level ? ` · ${personalCohort.level}` : ''}${personalCohort.major ? ` · ${personalCohort.major}` : ''}`
    : null

  return (
    <section className="board-panel" aria-label="Today's lectures">
      <div className="board-title">
        <Clock />
        <h2>
          Today’s lectures
          {dayState.todayAcademicDay ? ` · ${DAY_LABELS[dayState.todayAcademicDay]}` : ''}
        </h2>
        <Link to="/schedules">
          Timetable <ArrowRight />
        </Link>
      </div>

      {outdatedPref && (
        <div className="mt-3">
          <Notice kind="error">
            Your saved timetable section is outdated for this semester. Please re-select your
            section in Timetable.
          </Notice>
        </div>
      )}

      {truncated && (
        <div className="mt-3">
          <Notice kind="error">
            Your timetable query exceeded the page limit and may be incomplete. Narrow your saved
            section in Timetable for full accuracy.
          </Notice>
        </div>
      )}

      {!loading && !error && ambiguousCourses.length > 0 && (
        <div
          role="status"
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
        >
          <span className="flex items-start gap-2">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-600" />
            <span>
              <strong>Section selection needed:</strong>{' '}
              {ambiguousCourses.map((c) => c.moduleCode).join(', ')}{' '}
              {ambiguousCourses.length === 1 ? 'appears' : 'appear'} in multiple sections and{' '}
              {ambiguousCourses.length === 1 ? 'is' : 'are'} hidden from today’s confirmed lectures
              until you select your section.
            </span>
          </span>
          <Link
            to="/schedules?tab=mine"
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-amber-900 underline"
          >
            Choose my section <ArrowRight size={13} />
          </Link>
        </div>
      )}

      {loading ? (
        <p className="mt-4 text-sm text-slate-500">Checking today’s lectures…</p>
      ) : error ? (
        <div className="mt-4">
          <Notice kind="error">{error}</Notice>
          <button
            type="button"
            onClick={() => loadPersonalLectures()}
            className="mt-3 cursor-pointer text-sm font-semibold text-brand-700 underline"
          >
            Try again
          </button>
        </div>
      ) : dayState.status === 'after-term' ? (
        <div className="board-empty">
          <h3>Semester has ended</h3>
          <p>
            No further lectures are scheduled for this academic term. Browse the archived timetable
            anytime.
          </p>
          <Link to="/schedules">
            Open timetable <ArrowRight size={16} />
          </Link>
        </div>
      ) : dayState.status === 'before-term' ? (
        <div className="board-empty">
          <h3>Semester has not started yet</h3>
          <p>
            {dayState.nextTeachingLabel
              ? `Teaching resumes on ${dayState.nextTeachingLabel}.`
              : 'Check your upcoming timetable ahead of the semester start.'}
          </p>
          <Link to="/schedules">
            View timetable <ArrowRight size={16} />
          </Link>
        </div>
      ) : dayState.status === 'holiday' ? (
        <div className="board-empty">
          <h3>University holiday</h3>
          <p>
            No regular lectures today.
            {dayState.nextTeachingLabel && nextDayLectures.length > 0
              ? ` Next teaching day: ${dayState.nextTeachingLabel} (${nextDayLectures[0].startTime} ${nextDayLectures[0].moduleCode || nextDayLectures[0].moduleName}).`
              : dayState.nextTeachingLabel
                ? ` Teaching resumes on ${dayState.nextTeachingLabel}.`
                : ''}
          </p>
          <Link to="/schedules">
            Open timetable <ArrowRight size={16} />
          </Link>
        </div>
      ) : dayState.status === 'friday' ? (
        <div className="board-empty">
          <h3>No lectures on Friday</h3>
          <p>
            Enjoy your weekend!
            {dayState.nextTeachingLabel && nextDayLectures.length > 0
              ? ` Next up on ${dayState.nextTeachingLabel}: ${nextDayLectures.length} ${nextDayLectures.length === 1 ? 'class' : 'classes'}.`
              : ' Check your Saturday–Thursday timetable anytime.'}
          </p>
          <Link to="/schedules">
            Open timetable <ArrowRight size={16} />
          </Link>
        </div>
      ) : todayLectures.length === 0 ? (
        <div className="board-empty">
          <h3>
            {ambiguousCourses.length > 0 && weeklySessions.length === 0
              ? 'Select your course sections'
              : sourceMode !== 'none'
                ? 'No lectures scheduled today'
                : 'Set your personal timetable'}
          </h3>
          <p>
            {ambiguousCourses.length > 0 && weeklySessions.length === 0
              ? 'Your enrolled courses match multiple sections. Pick your exact section in My Courses so your personal lectures appear here.'
              : sourceMode !== 'none'
                ? `You have no confirmed classes on ${DAY_LABELS[dayState.todayAcademicDay!]}.`
                : 'Save your department and section in Timetable or add your enrolled courses in Profile to see today’s classes here.'}
          </p>
          <Link to={ambiguousCourses.length > 0 ? '/schedules?tab=mine' : '/schedules'}>
            {ambiguousCourses.length > 0
              ? 'Resolve sections in My Courses'
              : sourceMode !== 'none'
                ? 'View full week'
                : 'Choose my section'}{' '}
            <ArrowRight size={16} />
          </Link>
        </div>
      ) : (
        <>
          <p className="mt-3 text-xs text-slate-600">
            {sourceMode === 'personalized'
              ? 'Personalized My Courses & pinned sections · '
              : cohortLabel
                ? `Saved section fallback (${cohortLabel}) · Add courses in Profile for personalized matching · `
                : ''}
            All times in Erbil (Asia/Baghdad)
          </p>
          <div>
            {todayLectures.map((s) => {
              const end = parseMinutes(s.endTime)
              const inProgress = s.id === inProgressId
              const isNext = s.id === nextUpcomingId
              const completed = !inProgress && end !== null && end <= nowBaghdadMin
              return (
                <div key={s.id} className={`board-row ${completed ? 'opacity-60' : ''}`}>
                  <div
                    className={`flex w-20 shrink-0 flex-col items-center rounded-2xl py-2 text-xs font-semibold ${
                      inProgress
                        ? 'bg-emerald-700 text-white'
                        : isNext
                          ? 'bg-brand-600 text-white'
                          : 'bg-navy-900 text-white'
                    }`}
                  >
                    <span>{s.startTime ?? 'TBA'}</span>
                    <span className="text-[10px] font-normal opacity-80">{s.endTime ?? ''}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {s.moduleCode && (
                        <span className="rounded-md bg-brand-600/10 px-1.5 py-0.5 text-[11px] font-bold text-brand-700">
                          {s.moduleCode}
                        </span>
                      )}
                      {inProgress && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                          In progress
                        </span>
                      )}
                      {isNext && (
                        <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-bold uppercase text-brand-800">
                          Next up
                        </span>
                      )}
                      {completed && (
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                          Completed
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-semibold text-navy-950">{s.moduleName}</p>
                    <p className="mt-0.5 text-xs text-slate-600">{s.moduleLeader || 'TBA'}</p>
                  </div>
                  {s.room && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-navy-900">
                      <MapPin size={12} className="text-brand-600" />
                      {s.room}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
          {allFinishedToday && dayState.nextTeachingLabel && nextDayLectures.length > 0 && (
            <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
              All done for today. Next on <strong>{dayState.nextTeachingLabel}</strong>:{' '}
              {nextDayLectures[0].startTime}{' '}
              {nextDayLectures[0].moduleCode || nextDayLectures[0].moduleName}
              {nextDayLectures[0].room ? ` (${nextDayLectures[0].room})` : ''}.
            </p>
          )}
        </>
      )}
    </section>
  )
}
