import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, CalendarDays, RefreshCw } from 'lucide-react'
import CalendarAgenda from '../components/academic-calendar/CalendarAgenda'
import CalendarGrid from '../components/academic-calendar/CalendarGrid'
import CalendarToolbar, {
  type CalendarViewMode,
} from '../components/academic-calendar/CalendarToolbar'
import EventDetailsModal from '../components/academic-calendar/EventDetailsModal'
import PlanStudyGroupModal from '../components/schedules/PlanStudyGroupModal'
import { Notice } from '../components/ui'
import {
  addDaysIso,
  adaptStudyGroupsToEvents,
  baghdadParts,
  deduplicateAcademicEvents,
  detectAcademicConflicts,
  downloadUnifiedCalendarIcs,
  expandLecturesForRange,
  formatBaghdadLongDate,
  formatShortDayHeader,
  getMonthGridDays,
  getWeekRangeSatToFri,
  parseIsoDateUtc,
  sortAcademicEvents,
  useAcademicCalendarData,
  type AcademicEvent,
  type AcademicEventCategory,
  type TimelineGap,
} from '../lib/academic-calendar'
import { useAuth } from '../lib/auth'

function getDefaultView(): CalendarViewMode {
  if (typeof window !== 'undefined' && window.innerWidth < 768) {
    return 'agenda'
  }
  return 'week'
}

export default function AcademicCalendar() {
  const { user } = useAuth()
  const [nowMs, setNowMs] = useState(Date.now)
  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 60_000)
    return () => window.clearInterval(t)
  }, [])

  const todayIso = useMemo(() => baghdadParts(nowMs).dateIso, [nowMs])
  const [view, setView] = useState<CalendarViewMode>(getDefaultView)
  const [anchorDateIso, setAnchorDateIso] = useState<string>(todayIso)
  const [enabledCategories, setEnabledCategories] = useState<Set<AcademicEventCategory>>(
    () => new Set<AcademicEventCategory>(['lecture', 'study-group']),
  )
  const [selectedEvent, setSelectedEvent] = useState<AcademicEvent | null>(null)
  const [plannerOpen, setPlannerOpen] = useState(false)
  const [plannerMeetingAt, setPlannerMeetingAt] = useState('')
  const [exportMessage, setExportMessage] = useState('')

  // Clear modal/banner UI state immediately on account switch
  useEffect(() => {
    setSelectedEvent(null)
    setPlannerOpen(false)
    setPlannerMeetingAt('')
    setExportMessage('')
  }, [user?.id])

  const data = useAcademicCalendarData(user?.id || '')

  // Compute active date range for the selected calendar view
  const range = useMemo(() => {
    if (view === 'day') {
      return {
        startIso: anchorDateIso,
        endIso: anchorDateIso,
        label: formatBaghdadLongDate(anchorDateIso),
      }
    }
    if (view === 'week') {
      const w = getWeekRangeSatToFri(anchorDateIso)
      const s = formatShortDayHeader(w.startIso)
      const e = formatShortDayHeader(w.endIso)
      const monthYear = new Intl.DateTimeFormat('en-GB', {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(parseIsoDateUtc(w.endIso))
      return {
        startIso: w.startIso,
        endIso: w.endIso,
        label: `${s.weekdayShort} ${s.dayNum} – ${e.weekdayShort} ${e.dayNum} ${monthYear}`,
      }
    }
    if (view === 'month') {
      const m = getMonthGridDays(anchorDateIso)
      return {
        startIso: m.startIso,
        endIso: m.endIso,
        label: m.monthLabel,
      }
    }
    // Agenda: 14-day window starting from anchorDateIso
    const endIso = addDaysIso(anchorDateIso, 13)
    const s = formatShortDayHeader(anchorDateIso)
    const e = formatShortDayHeader(endIso)
    return {
      startIso: anchorDateIso,
      endIso,
      label: `Agenda · ${s.weekdayShort} ${s.dayNum} – ${e.weekdayShort} ${e.dayNum}`,
    }
  }, [view, anchorDateIso])

  // Compute ALL events in range BEFORE presentation category filters so conflicts are never concealed
  const allRangeEvents = useMemo(() => {
    const lectures = expandLecturesForRange(
      data.lectureSessions,
      range.startIso,
      range.endIso,
      data.term,
      nowMs,
    )
    const groups = adaptStudyGroupsToEvents(data.studyGroups, nowMs).filter(
      (g) => g.dateIso >= range.startIso && g.dateIso <= range.endIso,
    )
    return sortAcademicEvents(deduplicateAcademicEvents([...lectures, ...groups]))
  }, [
    data.lectureSessions,
    data.studyGroups,
    data.term,
    range.startIso,
    range.endIso,
    nowMs,
  ])

  const conflicts = useMemo(() => detectAcademicConflicts(allRangeEvents), [allRangeEvents])

  const rangeEvents = useMemo(
    () => allRangeEvents.filter((e) => enabledCategories.has(e.category)),
    [allRangeEvents, enabledCategories],
  )

  const handlePrev = () => {
    if (view === 'day') setAnchorDateIso((d) => addDaysIso(d, -1))
    else if (view === 'week') setAnchorDateIso((d) => addDaysIso(d, -7))
    else if (view === 'agenda') setAnchorDateIso((d) => addDaysIso(d, -14))
    else {
      const d = parseIsoDateUtc(anchorDateIso)
      d.setUTCMonth(d.getUTCMonth() - 1)
      setAnchorDateIso(d.toISOString().slice(0, 10))
    }
  }

  const handleNext = () => {
    if (view === 'day') setAnchorDateIso((d) => addDaysIso(d, 1))
    else if (view === 'week') setAnchorDateIso((d) => addDaysIso(d, 7))
    else if (view === 'agenda') setAnchorDateIso((d) => addDaysIso(d, 14))
    else {
      const d = parseIsoDateUtc(anchorDateIso)
      d.setUTCMonth(d.getUTCMonth() + 1)
      setAnchorDateIso(d.toISOString().slice(0, 10))
    }
  }

  const handleToggleCategory = (cat: AcademicEventCategory) => {
    setEnabledCategories((prev) => {
      const next = new Set(prev)
      if (next.has(cat)) next.delete(cat)
      else next.add(cat)
      return next
    })
  }

  const exportableEvents = useMemo(
    () => rangeEvents.filter((e) => e.status !== 'cancelled' && e.status !== 'archived'),
    [rangeEvents],
  )
  const exportDisabled =
    data.loading ||
    data.lecturesTruncated ||
    (Boolean(data.lecturesError) && enabledCategories.has('lecture')) ||
    (Boolean(data.groupsError) && enabledCategories.has('study-group')) ||
    exportableEvents.length === 0

  const exportDisabledReason = data.lecturesTruncated
    ? 'Cannot export while lecture results are truncated.'
    : Boolean(data.lecturesError) || Boolean(data.groupsError)
      ? 'Resolve loading errors before exporting.'
      : 'No active events in the selected range to export.'

  const handleExportIcs = () => {
    const res = downloadUnifiedCalendarIcs(
      exportableEvents,
      `ukh-academic-calendar-${range.startIso}-to-${range.endIso}.ics`,
      {
        calendarName: 'UKHConnect Academic Calendar',
        categories: Array.from(enabledCategories),
      },
    )
    if (res.eventCount > 0) {
      setExportMessage(
        `Exported ${res.eventCount} ${res.eventCount === 1 ? 'activity' : 'activities'} (${range.startIso} to ${range.endIso}).` +
          (res.includesProvisional
            ? ' Provisional lecture dates included because official semester boundaries are unconfigured.'
            : ''),
      )
    }
  }

  const handlePlanGap = (gap: TimelineGap) => {
    setPlannerMeetingAt(gap.datetimeLocal)
    setPlannerOpen(true)
  }

  const plannerDept = data.savedCohort?.department || data.meta?.departments[0]?.code || ''
  const plannerLevel = data.savedCohort?.level || ''
  const plannerMajor = data.savedCohort?.major || ''

  return (
    <div className="campus-board space-y-5">
      <section className="campus-welcome">
        <p className="inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.08] px-3 py-1 text-[11px] font-semibold uppercase tracking-[.14em] text-white/90">
          <span className="h-1.5 w-1.5 rounded-full bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.85)]" />
          Personal Academic Schedule · Asia/Baghdad
        </p>
        <h1 className="my-4 text-3xl font-semibold tracking-[-.04em] sm:text-4xl lg:text-[46px] lg:leading-[1.08]">
          Academic Calendar
        </h1>
        <p className="max-w-2xl text-sm text-white/80 sm:text-[15px]">
          Your combined personal lectures and joined or organized study groups in one view. Looking
          for another department?{' '}
          <Link to="/schedules" className="font-semibold text-white underline underline-offset-4 hover:text-sky-200">
            Browse university-wide Timetables
          </Link>
          .
        </p>
      </section>

      <CalendarToolbar
        view={view}
        onViewChange={setView}
        anchorDateIso={anchorDateIso}
        onAnchorDateChange={setAnchorDateIso}
        periodLabel={range.label}
        onPrev={handlePrev}
        onNext={handleNext}
        onToday={() => setAnchorDateIso(todayIso)}
        enabledCategories={enabledCategories}
        onToggleCategory={handleToggleCategory}
        onExportIcs={handleExportIcs}
        exportDisabled={exportDisabled}
        exportDisabledReason={exportDisabledReason}
        onOpenPlanner={
          data.meta
            ? () => {
                setPlannerMeetingAt('')
                setPlannerOpen(true)
              }
            : undefined
        }
      />

      {exportMessage && (
        <Notice kind="success">
          <div className="flex items-center justify-between gap-3">
            <span>{exportMessage}</span>
            <button
              type="button"
              onClick={() => setExportMessage('')}
              className="cursor-pointer text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        </Notice>
      )}

      {/* Partial-failure & data quality banners */}
      {data.lecturesError && (
        <div className="space-y-2">
          <Notice kind="error">
            Lectures unavailable: {data.lecturesError}
            {!data.groupsError ? ' Your study groups are still shown below.' : ''}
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
            {!data.lecturesError ? ' Your lectures are still shown below.' : ''}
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
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          Your personalized lecture list reached the pagination limit. Narrow your selections in{' '}
          <Link to="/schedules?tab=mine" className="font-semibold underline">
            My Courses
          </Link>{' '}
          so no lectures are omitted.
        </div>
      )}

      {data.ambiguousCourses.length > 0 && (
        <div className="flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-700" />
            <p>
              <strong>
                {data.ambiguousCourses.length}{' '}
                {data.ambiguousCourses.length === 1 ? 'course has' : 'courses have'} unresolved
                sections.
              </strong>{' '}
              Alternative sections are excluded until you pin your section.
            </p>
          </div>
          <Link
            to="/schedules?tab=mine"
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-900 px-3 py-1.5 font-semibold text-white hover:bg-amber-800"
          >
            Select sections <ArrowRight size={12} />
          </Link>
        </div>
      )}

      {!data.loading && !data.lecturesError && data.lectureSourceMode === 'none' && (
        <div className="flex flex-col gap-3 rounded-2xl border border-brand-200/80 bg-white/95 p-4 text-xs text-slate-700 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <CalendarDays size={16} className="mt-0.5 shrink-0 text-brand-700" />
            <p>
              <strong className="text-slate-900">No timetable section saved yet.</strong> Pick your
              Department, Level, and Major in Timetable (or pin courses) so your weekly lectures
              appear here automatically.
            </p>
          </div>
          <Link
            to="/schedules"
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-navy-950 px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-900"
          >
            Set up timetable <ArrowRight size={13} />
          </Link>
        </div>
      )}

      {data.term && !data.term.datesConfigured && data.lectureSessions.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
          <span>
            Official semester start and end dates are not configured yet. Weekly lecture occurrences
            are shown provisionally and are not guaranteed for future months.
          </span>
          <Link to="/schedules" className="font-semibold text-brand-700 hover:underline">
            Timetable <CalendarDays size={12} className="inline" />
          </Link>
        </div>
      )}

      {data.loading ? (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6" aria-busy="true">
          <div className="h-8 w-48 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-64 animate-pulse rounded-xl bg-slate-100" />
        </div>
      ) : view === 'agenda' ? (
        <CalendarAgenda
          events={rangeEvents}
          conflicts={conflicts}
          todayIso={todayIso}
          onSelectEvent={setSelectedEvent}
        />
      ) : (
        <CalendarGrid
          view={view}
          anchorDateIso={anchorDateIso}
          todayIso={todayIso}
          nowMs={nowMs}
          events={rangeEvents}
          conflicts={conflicts}
          holidays={data.term?.holidays ?? []}
          onSelectEvent={setSelectedEvent}
          onSelectDay={(dateIso) => {
            setAnchorDateIso(dateIso)
            setView('day')
          }}
          onPlanGap={data.meta ? handlePlanGap : undefined}
        />
      )}

      <EventDetailsModal
        event={selectedEvent}
        conflict={selectedEvent ? conflicts.get(selectedEvent.id) : undefined}
        onClose={() => setSelectedEvent(null)}
      />

      {data.meta && (
        <PlanStudyGroupModal
          open={plannerOpen}
          onClose={() => setPlannerOpen(false)}
          meta={data.meta}
          initialDepartment={plannerDept}
          initialLevel={plannerLevel}
          initialMajor={plannerMajor}
          initialMeetingAt={plannerMeetingAt}
        />
      )}
    </div>
  )
}
