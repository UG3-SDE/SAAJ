import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarClock,
  Clock,
  RefreshCw,
  Users,
} from 'lucide-react'
import {
  addDaysIso,
  adaptStudyGroupsToEvents,
  baghdadParts,
  buildDailyTimelineGaps,
  computeDailySummary,
  deduplicateAcademicEvents,
  detectAcademicConflicts,
  expandLecturesForRange,
  filterEventsForDate,
  findCurrentAndNextActivity,
  formatShortDayHeader,
  sortAcademicEvents,
  useAcademicCalendarData,
  type AcademicEvent,
  type TimelineGap,
} from '../../lib/academic-calendar'
import PlanStudyGroupModal from '../schedules/PlanStudyGroupModal'
import { Notice } from '../ui'
import DailyTimeline from './DailyTimeline'
import EventDetailsModal from './EventDetailsModal'
import NextActivityCard from './NextActivityCard'

interface MyDayProps {
  userId: string
  nowMs: number
}

function formatFreeMinutes(minutes: number): string {
  if (minutes <= 0) return '0 min'
  if (minutes >= 60) {
    const h = Math.floor(minutes / 60)
    const m = minutes % 60
    return m === 0 ? `${h}h` : `${h}h ${m}m`
  }
  return `${minutes}m`
}

export default function MyDay({ userId, nowMs }: MyDayProps) {
  const data = useAcademicCalendarData(userId)
  const [selectedEvent, setSelectedEvent] = useState<AcademicEvent | null>(null)
  const [plannerGap, setPlannerGap] = useState<TimelineGap | null>(null)

  const todayIso = useMemo(() => baghdadParts(nowMs).dateIso, [nowMs])
  const previewEndIso = useMemo(() => addDaysIso(todayIso, 7), [todayIso])

  const allEvents = useMemo(() => {
    const lectureEvents = expandLecturesForRange(
      data.lectureSessions,
      todayIso,
      previewEndIso,
      data.term,
      nowMs,
    )
    const groupEvents = adaptStudyGroupsToEvents(data.studyGroups, nowMs)
    return sortAcademicEvents(deduplicateAcademicEvents([...lectureEvents, ...groupEvents]))
  }, [data.lectureSessions, data.studyGroups, data.term, todayIso, previewEndIso, nowMs])

  const todayEvents = useMemo(
    () => filterEventsForDate(allEvents, todayIso),
    [allEvents, todayIso],
  )
  const todayConflicts = useMemo(() => detectAcademicConflicts(todayEvents), [todayEvents])
  const todayGaps = useMemo(() => buildDailyTimelineGaps(todayEvents), [todayEvents])
  const summary = useMemo(
    () => computeDailySummary(todayEvents, todayGaps, nowMs),
    [todayEvents, todayGaps, nowMs],
  )
  const { current, nextToday } = useMemo(
    () => findCurrentAndNextActivity(allEvents, todayIso, nowMs),
    [allEvents, todayIso, nowMs],
  )

  const nextDayPreview = useMemo(() => {
    for (let offset = 1; offset <= 7; offset += 1) {
      const candidateIso = addDaysIso(todayIso, offset)
      const items = filterEventsForDate(allEvents, candidateIso).filter(
        (e) => e.status !== 'cancelled' && e.status !== 'archived',
      )
      if (items.length > 0) {
        return { dateIso: candidateIso, events: items }
      }
    }
    return null
  }, [allEvents, todayIso])

  const isTodayHoliday = useMemo(
    () => Boolean(data.term?.holidays?.includes(todayIso)),
    [data.term, todayIso],
  )

  const hasPreferencesOrEvents =
    data.lectureSourceMode !== 'none' ||
    data.ambiguousCourses.length > 0 ||
    data.studyGroups.length > 0

  const hasIncompleteData = Boolean(
    data.lecturesError ||
      data.groupsError ||
      data.lecturesTruncated ||
      data.ambiguousCourses.length > 0,
  )

  const plannerDept = data.savedCohort?.department || data.meta?.departments[0]?.code || ''
  const plannerLevel = data.savedCohort?.level || ''
  const plannerMajor = data.savedCohort?.major || ''

  return (
    <section className="board-panel" aria-label="My Day">
      <div className="board-title">
        <CalendarClock />
        <h2>My Day</h2>
        <Link to="/calendar">
          Academic Calendar <ArrowRight />
        </Link>
      </div>

      {data.loading ? (
        <div className="mt-4 space-y-3" aria-busy="true">
          <div className="h-28 animate-pulse rounded-2xl bg-slate-100" />
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
          </div>
          <div className="h-20 animate-pulse rounded-2xl bg-slate-100" />
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {/* Partial-failure notices — preserve whichever event source succeeded */}
          {data.lecturesError && (
            <div className="space-y-2">
              <Notice kind="error">
                Lectures unavailable: {data.lecturesError}
                {!data.groupsError && data.studyGroups.length > 0
                  ? ' Showing your study groups below.'
                  : ''}
              </Notice>
              <button
                type="button"
                onClick={data.reload}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline"
              >
                <RefreshCw size={12} /> Try again
              </button>
            </div>
          )}

          {data.groupsError && (
            <div className="space-y-2">
              <Notice kind="error">
                Study groups unavailable: {data.groupsError}
                {!data.lecturesError && data.lectureSessions.length > 0
                  ? ' Showing your lectures below.'
                  : ''}
              </Notice>
              {!data.lecturesError && (
                <button
                  type="button"
                  onClick={data.reload}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline"
                >
                  <RefreshCw size={12} /> Try again
                </button>
              )}
            </div>
          )}

          {data.lecturesTruncated && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
              Your lecture list reached the loading limit, so some lectures may be omitted. Open{' '}
              <Link to="/schedules?tab=mine" className="font-semibold underline">
                My Courses
              </Link>{' '}
              to narrow your sections.
            </div>
          )}

          {data.ambiguousCourses.length > 0 && (
            <div className="flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2">
                <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-700" />
                <div>
                  <p className="font-semibold">
                    {data.ambiguousCourses.length === 1
                      ? `${data.ambiguousCourses[0].moduleCode} has multiple sections`
                      : `${data.ambiguousCourses.length} courses have multiple sections`}
                  </p>
                  <p className="mt-0.5 text-amber-900">
                    Unresolved alternative sections are hidden from your confirmed schedule until
                    you pin your section.
                  </p>
                </div>
              </div>
              <Link
                to="/schedules?tab=mine"
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-900 px-3 py-1.5 font-semibold text-white hover:bg-amber-800"
              >
                Select sections <ArrowRight size={12} />
              </Link>
            </div>
          )}

          {data.lectureSourceMode === 'cohort-fallback' && data.savedCohort && (
            <div className="glass-surface-subtle flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-xs text-slate-700">
              <span>
                Showing saved cohort timetable:{' '}
                <strong className="text-navy-950">
                  {[data.savedCohort.department, data.savedCohort.level, data.savedCohort.major]
                    .filter(Boolean)
                    .join(' · ')}
                </strong>
              </span>
              <Link to="/schedules" className="font-semibold text-brand-700 hover:underline">
                Change cohort
              </Link>
            </div>
          )}

          {isTodayHoliday && (
            <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-950">
              <strong>University holiday ({todayIso}):</strong> Regular lectures are not scheduled
              today; joined study groups still appear below.
            </div>
          )}

          {/* Compact daily summary strip */}
          {(!data.lecturesError || !data.groupsError) && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/75 px-3.5 py-3">
                <p className="text-[10.5px] font-semibold uppercase tracking-[.08em] text-slate-500">
                  Lectures today
                </p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-navy-950">
                  {data.lecturesError ? '—' : summary.lectureCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/75 px-3.5 py-3">
                <p className="text-[10.5px] font-semibold uppercase tracking-[.08em] text-slate-500">
                  Study groups
                </p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-navy-950">
                  {data.groupsError ? '—' : summary.studyGroupCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/75 px-3.5 py-3">
                <p className="text-[10.5px] font-semibold uppercase tracking-[.08em] text-slate-500">
                  Remaining
                </p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-navy-950">
                  {summary.remainingCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/75 px-3.5 py-3">
                <p className="text-[10.5px] font-semibold uppercase tracking-[.08em] text-slate-500">
                  Est. timetable gaps
                </p>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-navy-950">
                  {hasIncompleteData ? '—' : formatFreeMinutes(summary.estimatedFreeMinutes)}
                </p>
                {hasIncompleteData && (
                  <p className="text-[10px] text-amber-800">Incomplete data</p>
                )}
              </div>
            </div>
          )}

          {/* Next Up / Happening Now card */}
          {(!data.lecturesError || !data.groupsError) && (
            <NextActivityCard
              currentEvents={current}
              nextEvent={nextToday}
              nextFutureDayEvent={nextDayPreview?.events[0] ?? null}
              conflicts={todayConflicts}
              nowMs={nowMs}
              todayIso={todayIso}
              term={data.term}
              hasPreferencesOrEvents={hasPreferencesOrEvents}
              onSelectEvent={setSelectedEvent}
            />
          )}

          {/* Unified daily timeline */}
          {todayEvents.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-[.12em] text-slate-500">
                  Today&apos;s timeline
                </h3>
                <span className="text-[11px] text-slate-500">Asia/Baghdad</span>
              </div>
              <DailyTimeline
                events={todayEvents}
                conflicts={todayConflicts}
                nowMs={nowMs}
                incompleteData={hasIncompleteData}
                onSelectEvent={setSelectedEvent}
                canOpenPlanner={Boolean(data.meta)}
                onPlanGap={(gap) => setPlannerGap(gap)}
              />
            </div>
          )}

          {/* Next academic day preview (includes Friday study groups) */}
          {nextDayPreview && (() => {
            const nextHdr = formatShortDayHeader(nextDayPreview.dateIso)
            return (
            <div className="glass-surface-subtle rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-[.12em] text-slate-500">
                  Up next · {nextHdr.weekdayShort} {nextHdr.dayNum}
                </h3>
                <span className="text-xs text-slate-500">
                  {nextDayPreview.events.length}{' '}
                  {nextDayPreview.events.length === 1 ? 'activity' : 'activities'}
                </span>
              </div>
              <div className="mt-2.5 space-y-2">
                {nextDayPreview.events.slice(0, 3).map((ev) => {
                  const isLecture = ev.category === 'lecture'
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedEvent(ev)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-left text-xs transition hover:border-slate-300"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                            isLecture
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-violet-100 text-violet-800'
                          }`}
                        >
                          {isLecture ? <BookOpen size={12} /> : <Users size={12} />}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-navy-950">
                            {ev.moduleCode ? `${ev.moduleCode} · ` : ''}
                            {ev.title}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">{ev.location}</p>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-semibold text-slate-600">
                        <Clock size={11} />
                        {ev.startTime}
                      </span>
                    </button>
                  )
                })}
                {nextDayPreview.events.length > 3 && (
                  <p className="text-right text-[11px] text-slate-500">
                    +{nextDayPreview.events.length - 3} more scheduled
                  </p>
                )}
              </div>
            </div>
            )
          })()}

          {summary.estimatedFreeMinutes > 0 && (
            <p className="text-[11px] text-slate-500">
              Timetable gap estimates reflect known lectures and study groups only and do not
              guarantee personal availability.
            </p>
          )}
        </div>
      )}

      <EventDetailsModal
        event={selectedEvent}
        conflict={selectedEvent ? todayConflicts.get(selectedEvent.id) : undefined}
        onClose={() => setSelectedEvent(null)}
      />

      {data.meta && (
        <PlanStudyGroupModal
          open={Boolean(plannerGap)}
          onClose={() => setPlannerGap(null)}
          meta={data.meta}
          initialDepartment={plannerDept}
          initialLevel={plannerLevel}
          initialMajor={plannerMajor}
          initialMeetingAt={plannerGap?.datetimeLocal || ''}
        />
      )}
    </section>
  )
}
