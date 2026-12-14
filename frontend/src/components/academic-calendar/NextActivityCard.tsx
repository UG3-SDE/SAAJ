import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Clock,
  MapPin,
  Users,
} from 'lucide-react'
import {
  formatCountdown,
  formatShortDayHeader,
  type AcademicEvent,
  type EventConflictInfo,
} from '../../lib/academic-calendar'
import type { TermConfig } from '../../lib/schedules'

interface NextActivityCardProps {
  currentEvents: AcademicEvent[]
  nextEvent: AcademicEvent | null
  nextFutureDayEvent: AcademicEvent | null
  conflicts: Map<string, EventConflictInfo>
  nowMs: number
  todayIso: string
  term: TermConfig | null
  hasPreferencesOrEvents: boolean
  onSelectEvent: (event: AcademicEvent) => void
}

export default function NextActivityCard({
  currentEvents,
  nextEvent,
  nextFutureDayEvent,
  conflicts,
  nowMs,
  todayIso,
  term,
  hasPreferencesOrEvents,
  onSelectEvent,
}: NextActivityCardProps) {
  const afterTerm = Boolean(term?.endsOn && todayIso > term.endsOn)

  if (currentEvents.length > 0) {
    const primary = currentEvents[0]
    const extraCount = currentEvents.length - 1
    const conflict = conflicts.get(primary.id)
    const isLecture = primary.category === 'lecture'
    return (
      <div className="glass-dark-card relative overflow-hidden rounded-2xl p-5 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[.14em] text-sky-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]" />
            Happening now
            {extraCount > 0 ? ` · +${extraCount} overlapping` : ''}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white/90">
            {isLecture ? <BookOpen size={11} /> : <Users size={11} />}
            {isLecture ? 'Lecture' : 'Study group'}
          </span>
        </div>

        <h3 className="mt-2.5 text-xl font-semibold tracking-tight text-white">
          {primary.moduleCode ? `${primary.moduleCode} · ` : ''}
          {primary.title}
        </h3>

        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-200">
          <span className="inline-flex items-center gap-1.5">
            <Clock size={14} className="text-sky-300" />
            {primary.endTime ? `${primary.startTime}–${primary.endTime}` : `${primary.startTime} (start)`}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin size={14} className="text-sky-300" />
            {primary.location}
          </span>
        </div>

        {conflict && (
          <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-medium text-amber-200">
            <AlertTriangle size={13} />
            {conflict.kind === 'confirmed'
              ? 'Overlaps with another confirmed activity'
              : 'Possible overlap with another activity'}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={() => onSelectEvent(primary)}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-sky-300 hover:text-white"
          >
            View details <ArrowRight size={13} />
          </button>
          {nextEvent && (
            <span className="text-xs text-slate-300">
              Next: <strong className="text-white">{nextEvent.title}</strong> (
              {formatCountdown(nextEvent.startMs, nowMs)})
            </span>
          )}
        </div>
      </div>
    )
  }

  if (nextEvent) {
    const isLecture = nextEvent.category === 'lecture'
    const conflict = conflicts.get(nextEvent.id)
    const countdown = formatCountdown(nextEvent.startMs, nowMs)
    return (
      <div className="glass-dark-card relative overflow-hidden rounded-2xl p-5 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[.12em] text-sky-300 tabular-nums">
            Next up — {countdown}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white/90">
            {isLecture ? <BookOpen size={11} /> : <Users size={11} />}
            {isLecture ? 'Lecture' : 'Study group'}
          </span>
        </div>

        <h3 className="mt-2.5 text-xl font-semibold tracking-tight text-white">
          {nextEvent.moduleCode ? `${nextEvent.moduleCode} · ` : ''}
          {nextEvent.title}
        </h3>

        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-200">
          <span className="inline-flex items-center gap-1.5">
            <Clock size={14} className="text-sky-300" />
            {nextEvent.endTime
              ? `${nextEvent.startTime}–${nextEvent.endTime}`
              : `${nextEvent.startTime} (end time not specified)`}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin size={14} className="text-sky-300" />
            {nextEvent.location}
          </span>
        </div>

        {conflict && (
          <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-2.5 py-1 text-xs font-medium text-amber-200">
            <AlertTriangle size={13} />
            {conflict.kind === 'confirmed'
              ? 'Scheduling conflict with another activity'
              : 'Possible overlap with another activity'}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={() => onSelectEvent(nextEvent)}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-sky-300 hover:text-white"
          >
            {isLecture ? 'View lecture details' : 'View study group details'}{' '}
            <ArrowRight size={13} />
          </button>
          <Link
            to={nextEvent.href}
            className="text-xs font-medium text-slate-300 hover:text-white hover:underline"
          >
            {isLecture ? 'Open Timetable' : 'Open study group'}
          </Link>
        </div>
      </div>
    )
  }

  if (!hasPreferencesOrEvents) {
    return (
      <div className="glass-surface-subtle rounded-2xl border-dashed border-slate-300/80 p-5">
        <p className="text-xs font-bold uppercase tracking-[.12em] text-slate-500">
          Set up your academic day
        </p>
        <h3 className="mt-1.5 text-base font-semibold text-navy-950">
          Choose your courses or timetable section
        </h3>
        <p className="mt-1 text-sm text-slate-600">
          Save your department cohort or pin your enrolled course sections to see live lectures,
          countdowns, and timetable gaps here.
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          <Link
            to="/schedules"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
          >
            Configure timetable <ArrowRight size={15} />
          </Link>
          <Link
            to="/study-groups"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:underline"
          >
            Browse study groups <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    )
  }

  if (afterTerm) {
    return (
      <div className="glass-surface-subtle rounded-2xl p-5">
        <p className="text-xs font-bold uppercase tracking-[.12em] text-slate-500">
          Semester concluded
        </p>
        <h3 className="mt-1.5 text-base font-semibold text-navy-950">
          Regular lectures ended on {term?.endsOn}
        </h3>
        <p className="mt-1 text-sm text-slate-600">
          Any independently scheduled study groups will still appear in your timeline and calendar.
        </p>
      </div>
    )
  }

  if (nextFutureDayEvent) {
    const nextHdr = formatShortDayHeader(nextFutureDayEvent.dateIso)
    return (
      <div className="glass-surface-subtle rounded-2xl p-5">
        <p className="text-xs font-bold uppercase tracking-[.12em] text-slate-500">
          Done for today · Next scheduled activity
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-navy-950">
              {nextFutureDayEvent.moduleCode ? `${nextFutureDayEvent.moduleCode} · ` : ''}
              {nextFutureDayEvent.title}
            </h3>
            <p className="mt-0.5 text-sm text-slate-600">
              {nextHdr.weekdayShort} {nextHdr.dayNum} · {nextFutureDayEvent.startTime}
              {nextFutureDayEvent.endTime ? `–${nextFutureDayEvent.endTime}` : ''} ·{' '}
              {nextFutureDayEvent.location}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectEvent(nextFutureDayEvent)}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
          >
            Details <ArrowRight size={13} />
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="glass-surface-subtle rounded-2xl p-5">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.12em] text-slate-500">
        <CalendarDays size={14} />
        All clear
      </div>
      <h3 className="mt-1.5 text-base font-semibold text-navy-950">
        No upcoming activities left today
      </h3>
      <p className="mt-1 text-sm text-slate-600">
        Browse university-wide timetables or find a study group to plan your next session.
      </p>
    </div>
  )
}
