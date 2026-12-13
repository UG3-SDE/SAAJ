import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  Clock,
  MapPin,
  Sparkles,
  Users,
} from 'lucide-react'
import {
  baghdadIsoToMs,
  buildDailyTimelineGaps,
  type AcademicEvent,
  type EventConflictInfo,
  type TimelineGap,
} from '../../lib/academic-calendar'

interface DailyTimelineProps {
  events: AcademicEvent[]
  conflicts: Map<string, EventConflictInfo>
  nowMs?: number
  incompleteData?: boolean
  onSelectEvent: (event: AcademicEvent) => void
  onPlanGap?: (gap: TimelineGap) => void
  canOpenPlanner?: boolean
}

function formatDurationMinutes(minutes: number): string {
  if (minutes >= 60) {
    const h = Math.floor(minutes / 60)
    const m = minutes % 60
    return m === 0 ? `${h} hr${h === 1 ? '' : 's'}` : `${h} hr ${m} min`
  }
  return `${minutes} minutes`
}

export default function DailyTimeline({
  events,
  conflicts,
  nowMs = Date.now(),
  incompleteData = false,
  onSelectEvent,
  onPlanGap,
  canOpenPlanner = false,
}: DailyTimelineProps) {
  const gaps = buildDailyTimelineGaps(events)
  const gapAfterEventIndex = new Map<number, TimelineGap>()
  const activeEvents = events.filter((e) => e.status !== 'cancelled' && e.status !== 'archived')

  for (const gap of gaps) {
    const idx = activeEvents.findIndex(
      (e) => (e.endTime ?? e.startTime) === gap.startTime && e.title === gap.beforeTitle,
    )
    if (idx !== -1) {
      const fullIdx = events.findIndex((e) => e.id === activeEvents[idx].id)
      if (fullIdx !== -1) gapAfterEventIndex.set(fullIdx, gap)
    }
  }

  return (
    <div className="space-y-2.5" aria-label="Today's academic timeline">
      {events.map((event, idx) => {
        const isLecture = event.category === 'lecture'
        const conflict = conflicts.get(event.id)
        const isCancelled = event.status === 'cancelled' || event.status === 'archived'
        const isCompleted = event.status === 'completed'
        const isInProgress = event.status === 'in-progress'
        const gapAfter = gapAfterEventIndex.get(idx)

        return (
          <div key={event.id} className="space-y-2.5">
            <button
              type="button"
              onClick={() => onSelectEvent(event)}
              className={`group flex w-full cursor-pointer items-start gap-3.5 rounded-2xl border p-3.5 text-left transition ${
                isInProgress
                  ? 'border-brand-300 bg-brand-50/70 shadow-xs'
                  : isCancelled
                    ? 'border-rose-200/80 bg-rose-50/50 backdrop-blur-sm opacity-75'
                    : isCompleted
                      ? 'glass-surface-subtle opacity-75 hover:opacity-100'
                      : 'glass-surface-subtle hover:bg-white/80'
              }`}
            >
              <div className="w-16 shrink-0 pt-0.5 font-mono text-xs font-semibold text-slate-600">
                <div className="text-navy-950">{event.startTime}</div>
                <div className="text-[11px] font-normal text-slate-500">
                  {event.endTime ? event.endTime : 'Start'}
                </div>
              </div>

              <div
                className={`mt-1 h-9 w-1 shrink-0 rounded-full ${
                  isLecture ? 'bg-sky-600' : 'bg-violet-600'
                }`}
                aria-hidden="true"
              />

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      isLecture
                        ? 'bg-sky-100 text-sky-900'
                        : 'bg-violet-100 text-violet-900'
                    }`}
                  >
                    {isLecture ? <BookOpen size={10} /> : <Users size={10} />}
                    {isLecture ? 'Lecture' : 'Study group'}
                  </span>
                  {event.moduleCode && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                      {event.moduleCode}
                    </span>
                  )}
                  {isInProgress && (
                    <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                      {!isLecture && event.durationCertainty === 'unknown'
                        ? 'Started · end unknown'
                        : 'In progress'}
                    </span>
                  )}
                  {isCompleted && (
                    <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                      Completed
                    </span>
                  )}
                  {isCancelled && (
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-800">
                      {event.status === 'cancelled' ? 'Cancelled' : 'Archived'}
                    </span>
                  )}
                  {conflict && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        conflict.kind === 'confirmed'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      <AlertTriangle size={10} />
                      {conflict.kind === 'confirmed' ? 'Conflict' : 'Possible overlap'}
                    </span>
                  )}
                </div>

                <p
                  className={`mt-1 truncate text-sm font-semibold text-navy-950 group-hover:text-brand-700 ${
                    isCancelled ? 'line-through' : ''
                  }`}
                >
                  {event.title}
                </p>

                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={12} className="text-slate-400" />
                    {event.location}
                  </span>
                  {event.meta.instructor && (
                    <span className="truncate">{event.meta.instructor}</span>
                  )}
                  {!isLecture && event.durationCertainty === 'unknown' && (
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <Clock size={11} />
                      End time not specified
                    </span>
                  )}
                </div>
              </div>
            </button>

            {gapAfter && (() => {
              const gapStartMs = baghdadIsoToMs(gapAfter.dateIso, gapAfter.startTime)
              const gapEndMs = baghdadIsoToMs(gapAfter.dateIso, gapAfter.endTime)
              const isExpired = gapEndMs <= nowMs || gapStartMs <= nowMs
              const disablePlan = isExpired || incompleteData

              return (
                <div
                  className={`flex flex-col gap-2 rounded-2xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
                    isExpired
                      ? 'border-slate-200 bg-slate-50/70 opacity-75'
                      : 'border-emerald-200/80 bg-emerald-50/50'
                  }`}
                >
                  <div className="min-w-0">
                    <p
                      className={`text-xs font-semibold ${
                        isExpired ? 'text-slate-600' : 'text-emerald-950'
                      }`}
                    >
                      {gapAfter.startTime}–{gapAfter.endTime} ·{' '}
                      {formatDurationMinutes(gapAfter.durationMinutes)} timetable gap
                      {isExpired ? ' (passed)' : ''}
                    </p>
                    <p
                      className={`mt-0.5 text-xs ${
                        isExpired ? 'text-slate-500' : 'text-emerald-800/90'
                      }`}
                    >
                      Between {gapAfter.beforeTitle} and {gapAfter.afterTitle}.
                      {incompleteData
                        ? ' Incomplete schedule data — resolve missing/ambiguous sources before relying on this gap.'
                        : gapAfter.hasUnknownDurationNeighbor
                          ? ' Estimated only — preceding study group has no specified end time.'
                          : ' Based on known timetable commitments.'}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {canOpenPlanner && onPlanGap ? (
                      <button
                        type="button"
                        disabled={disablePlan}
                        title={
                          isExpired
                            ? 'This timetable gap has already started or passed.'
                            : incompleteData
                              ? 'Schedule data is incomplete.'
                              : 'Plan a study group in this gap'
                        }
                        onClick={() => onPlanGap(gapAfter)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-emerald-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
                      >
                        <Sparkles size={12} />
                        {isExpired ? 'Gap passed' : 'Plan study group'}
                      </button>
                    ) : !disablePlan ? (
                      <Link
                        to="/study-groups/create"
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        <Sparkles size={12} />
                        Plan study group
                      </Link>
                    ) : null}
                    <Link
                      to="/study-groups"
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-50"
                    >
                      Explore groups
                    </Link>
                    <Link
                      to="/calendar"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-900 hover:underline"
                    >
                      <CalendarDays size={12} />
                      Open Academic Calendar
                    </Link>
                  </div>
                </div>
              )
            })()}
          </div>
        )
      })}
    </div>
  )
}
