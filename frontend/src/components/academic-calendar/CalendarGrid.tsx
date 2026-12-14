import { useEffect, useState } from 'react'
import { AlertTriangle, BookOpen, Clock, MapPin, Sparkles, Users } from 'lucide-react'
import {
  baghdadIsoToMs,
  buildDailyTimelineGaps,
  filterEventsForDate,
  formatBaghdadLongDate,
  formatShortDayHeader,
  getMonthGridDays,
  getWeekRangeSatToFri,
  type AcademicEvent,
  type EventConflictInfo,
  type TimelineGap,
} from '../../lib/academic-calendar'
import { parseMinutes } from '../../lib/schedules'

interface CalendarGridProps {
  view: 'day' | 'week' | 'month'
  anchorDateIso: string
  todayIso: string
  nowMs?: number
  events: AcademicEvent[]
  conflicts: Map<string, EventConflictInfo>
  holidays: readonly string[]
  onSelectEvent: (event: AcademicEvent) => void
  onSelectDay: (dateIso: string) => void
  onPlanGap?: (gap: TimelineGap) => void
}

interface OverlapCluster {
  events: AcademicEvent[]
}

/**
 * Groups events on the same day into overlap clusters so overlapping events render
 * side-by-side instead of hiding behind each other.
 */
function clusterOverlappingEvents(dayEvents: readonly AcademicEvent[]): OverlapCluster[] {
  const clusters: OverlapCluster[] = []
  let current: AcademicEvent[] = []
  let clusterEndMin = -1

  for (const e of dayEvents) {
    const start = parseMinutes(e.startTime) ?? 0
    const end = e.endTime ? (parseMinutes(e.endTime) ?? start + 60) : start + 60
    if (current.length === 0) {
      current = [e]
      clusterEndMin = end
    } else if (start < clusterEndMin) {
      current.push(e)
      clusterEndMin = Math.max(clusterEndMin, end)
    } else {
      clusters.push({ events: current })
      current = [e]
      clusterEndMin = end
    }
  }
  if (current.length > 0) clusters.push({ events: current })
  return clusters
}

function EventCardButton({
  event,
  conflict,
  compact = false,
  onSelect,
}: {
  event: AcademicEvent
  conflict?: EventConflictInfo
  compact?: boolean
  onSelect: () => void
}) {
  const isLecture = event.category === 'lecture'
  const isCancelled = event.status === 'cancelled' || event.status === 'archived'

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group w-full cursor-pointer rounded-xl border border-l-[3px] text-left shadow-2xs transition ${
        compact ? 'p-2' : 'p-3'
      } ${
        isCancelled
          ? 'border-rose-200 border-l-rose-400 bg-rose-50/50 text-slate-600 opacity-75'
          : isLecture
            ? 'border-slate-200/90 border-l-brand-600 bg-white/95 hover:border-brand-300 hover:bg-brand-50/40'
            : 'border-slate-200/90 border-l-indigo-600 bg-white/95 hover:border-indigo-300 hover:bg-indigo-50/40'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span
          className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
            isLecture ? 'bg-brand-50 text-brand-800' : 'bg-indigo-50 text-indigo-800'
          }`}
        >
          {isLecture ? <BookOpen size={10} /> : <Users size={10} />}
          {isLecture ? 'Lecture' : 'Study group'}
        </span>
        {conflict && (
          <span
            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
              conflict.kind === 'confirmed'
                ? 'bg-amber-100 text-amber-900'
                : 'bg-slate-200 text-slate-700'
            }`}
            title={
              conflict.kind === 'confirmed'
                ? 'Confirmed scheduling conflict'
                : 'Possible overlap (unknown study group duration)'
            }
          >
            <AlertTriangle size={10} />
            {conflict.kind === 'confirmed' ? 'Conflict' : 'Overlap?'}
          </span>
        )}
      </div>

      <p
        className={`mt-1 font-semibold leading-snug text-navy-950 group-hover:text-brand-700 ${
          compact ? 'line-clamp-2 text-xs' : 'text-sm'
        } ${isCancelled ? 'line-through' : ''}`}
      >
        {event.moduleCode ? `${event.moduleCode} · ` : ''}
        {event.title}
      </p>

      <div
        className={`mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-slate-600 ${
          compact ? 'text-[11px]' : 'text-xs'
        }`}
      >
        <span className="inline-flex items-center gap-1 font-mono">
          <Clock size={11} className="text-slate-400" />
          {event.endTime ? `${event.startTime}–${event.endTime}` : `${event.startTime}`}
        </span>
        <span className="inline-flex min-w-0 items-center gap-1 truncate">
          <MapPin size={11} className="shrink-0 text-slate-400" />
          <span className="truncate">{event.location}</span>
        </span>
      </div>
    </button>
  )
}

function useIsMdUp(): boolean {
  const [isMdUp, setIsMdUp] = useState(() => {
    if (typeof window === 'undefined') return true
    if (typeof window.matchMedia === 'function') {
      return window.matchMedia('(min-width: 768px)').matches || window.innerWidth >= 768
    }
    return window.innerWidth >= 768
  })

  useEffect(() => {
    if (typeof window === 'undefined') return
    const check = () => {
      const mqlMatches =
        typeof window.matchMedia === 'function'
          ? window.matchMedia('(min-width: 768px)').matches
          : false
      setIsMdUp(mqlMatches || window.innerWidth >= 768)
    }
    const mql =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(min-width: 768px)')
        : null
    mql?.addEventListener?.('change', check)
    window.addEventListener('resize', check)
    check()
    return () => {
      mql?.removeEventListener?.('change', check)
      window.removeEventListener('resize', check)
    }
  }, [])

  return isMdUp
}

export default function CalendarGrid({
  view,
  anchorDateIso,
  todayIso,
  nowMs = Date.now(),
  events,
  conflicts,
  holidays,
  onSelectEvent,
  onSelectDay,
  onPlanGap,
}: CalendarGridProps) {
  const holidaySet = new Set(holidays)
  const isMdUp = useIsMdUp()
  const [mobileMonthDay, setMobileMonthDay] = useState(anchorDateIso)
  const [mobileWeekDay, setMobileWeekDay] = useState<string | null>(null)

  if (view === 'day') {
    const dayEvents = filterEventsForDate(events, anchorDateIso)
    const clusters = clusterOverlappingEvents(dayEvents)
    const gaps = buildDailyTimelineGaps(dayEvents)
    const isHoliday = holidaySet.has(anchorDateIso)

    return (
      <div className="glass-surface rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-semibold text-navy-950">
              {formatBaghdadLongDate(anchorDateIso)}
            </h3>
            <p className="text-xs text-slate-500">
              {dayEvents.length} {dayEvents.length === 1 ? 'activity' : 'activities'}
            </p>
          </div>
          {isHoliday && (
            <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-900">
              University holiday
            </span>
          )}
        </div>

        {dayEvents.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm font-semibold text-navy-950">No activities scheduled this day</p>
            <p className="mt-1 text-xs text-slate-500">
              {isHoliday
                ? 'Regular lectures are paused for a verified university holiday.'
                : 'Use the date controls to browse other days or open the Timetable.'}
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {clusters.map((cluster, idx) => (
              <div
                key={cluster.events.map((e) => e.id).join('-')}
                className={
                  cluster.events.length > 1
                    ? 'grid gap-2.5 sm:grid-cols-2'
                    : 'block'
                }
                aria-label={
                  cluster.events.length > 1 ? `Overlapping events group ${idx + 1}` : undefined
                }
              >
                {cluster.events.map((ev) => (
                  <EventCardButton
                    key={ev.id}
                    event={ev}
                    conflict={conflicts.get(ev.id)}
                    onSelect={() => onSelectEvent(ev)}
                  />
                ))}
              </div>
            ))}

            {gaps.length > 0 && onPlanGap && (
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                <p className="text-xs font-bold uppercase tracking-[.12em] text-slate-500">
                  Available timetable gaps
                </p>
                {gaps.map((gap) => {
                  const expired = baghdadIsoToMs(gap.dateIso, gap.startTime) <= nowMs
                  return (
                    <div
                      key={gap.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                        expired
                          ? 'border-slate-200 bg-slate-50/70 opacity-75'
                          : 'border-emerald-200 bg-emerald-50/60'
                      }`}
                    >
                      <span className={expired ? 'font-medium text-slate-600' : 'font-medium text-emerald-950'}>
                        {gap.startTime}–{gap.endTime} ({gap.durationMinutes} min between{' '}
                        {gap.beforeTitle} and {gap.afterTitle}){expired ? ' · passed' : ''}
                      </span>
                      <button
                        type="button"
                        disabled={expired}
                        onClick={() => onPlanGap(gap)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-emerald-900 px-3 py-1 font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
                      >
                        <Sparkles size={11} />
                        {expired ? 'Gap passed' : 'Plan study group'}
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  if (view === 'week') {
    const week = getWeekRangeSatToFri(anchorDateIso)
    const activeMobileWeekDay =
      mobileWeekDay && week.days.includes(mobileWeekDay) ? mobileWeekDay : null
    const visibleMobileDays = activeMobileWeekDay ? [activeMobileWeekDay] : week.days

    if (!isMdUp) {
      return (
        <div className="space-y-3" aria-label="Weekly schedule">
          {/* Interactive 7-day Sat–Fri week strip for instant day focus on narrow screens */}
          <div className="glass-surface rounded-2xl p-2.5">
            <div className="mb-2 flex items-center justify-between gap-2 px-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                Sat – Fri
              </span>
              <button
                type="button"
                onClick={() => setMobileWeekDay(null)}
                aria-pressed={activeMobileWeekDay === null}
                className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                  activeMobileWeekDay === null
                    ? 'bg-navy-950 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All 7 days
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {week.days.map((dateIso) => {
                const hdr = formatShortDayHeader(dateIso)
                const isToday = dateIso === todayIso
                const isSelected = activeMobileWeekDay === dateIso
                const dayEvents = filterEventsForDate(events, dateIso)
                const hasLecture = dayEvents.some((e) => e.category === 'lecture')
                const hasGroup = dayEvents.some((e) => e.category === 'study-group')
                return (
                  <button
                    key={dateIso}
                    type="button"
                    onClick={() =>
                      setMobileWeekDay((prev) => (prev === dateIso ? null : dateIso))
                    }
                    aria-pressed={isSelected}
                    className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center rounded-xl px-0.5 py-1 text-center transition ${
                      isSelected
                        ? 'bg-navy-950 text-white shadow-xs'
                        : isToday
                          ? 'bg-brand-100 text-brand-950'
                          : 'text-navy-950 hover:bg-white/70'
                    }`}
                  >
                    <span
                      className={`text-[10px] font-bold uppercase ${
                        isSelected ? 'text-sky-300' : 'text-slate-500'
                      }`}
                    >
                      {hdr.weekdayShort.slice(0, 2)}
                    </span>
                    <span className="text-xs font-semibold">{hdr.dayNum}</span>
                    <span className="mt-0.5 flex h-1.5 items-center gap-0.5" aria-hidden="true">
                      {hasLecture && (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isSelected ? 'bg-sky-300' : 'bg-sky-600'
                          }`}
                        />
                      )}
                      {hasGroup && (
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isSelected ? 'bg-violet-300' : 'bg-violet-600'
                          }`}
                        />
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Full-width stacked day cards (zero horizontal scroll) */}
          <div className="space-y-3">
            {visibleMobileDays.map((dateIso) => {
              const hdr = formatShortDayHeader(dateIso)
              const isToday = dateIso === todayIso
              const isFriday = week.days.indexOf(dateIso) === 6
              const isHoliday = holidaySet.has(dateIso)
              const dayEvents = filterEventsForDate(events, dateIso)
              const clusters = clusterOverlappingEvents(dayEvents)

              return (
                <section
                  key={dateIso}
                  className="glass-surface overflow-hidden rounded-2xl"
                >
                  <button
                    type="button"
                    onClick={() => onSelectDay(dateIso)}
                    className={`flex min-h-[48px] w-full cursor-pointer items-center justify-between border-b border-slate-200/80 px-4 py-2.5 text-left transition ${
                      isToday
                        ? 'border-l-[3px] border-l-brand-600 bg-brand-50/55 text-navy-950 hover:bg-brand-50/85'
                        : 'bg-slate-50/70 text-navy-950 hover:bg-white/80'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold tabular-nums ${
                          isToday
                            ? 'bg-navy-950 text-white shadow-xs ring-2 ring-brand-500/20'
                            : 'bg-white text-navy-950 ring-1 ring-slate-200/90'
                        }`}
                      >
                        {hdr.dayNum}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-navy-950">
                          {hdr.weekdayShort}
                        </span>
                        {isToday && (
                          <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-semibold text-brand-800">
                            Today
                          </span>
                        )}
                        {isHoliday && (
                          <span className="rounded-full border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                            Holiday
                          </span>
                        )}
                        {isFriday && !isHoliday && (
                          <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                            Off day
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="font-mono text-xs font-medium tabular-nums text-slate-500">
                      {dayEvents.length === 0
                        ? 'Free'
                        : `${dayEvents.length} ${dayEvents.length === 1 ? 'item' : 'items'}`}
                    </span>
                  </button>

                  <div className="p-3">
                    {dayEvents.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        {isHoliday
                          ? 'Regular lectures paused for a verified university holiday.'
                          : 'No activities scheduled.'}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {clusters.map((cluster) => (
                          <div
                            key={cluster.events.map((e) => e.id).join('-')}
                            className={
                              cluster.events.length > 1
                                ? 'space-y-2 rounded-xl border border-amber-200/80 bg-amber-50/40 p-1.5'
                                : 'block'
                            }
                          >
                            {cluster.events.map((ev) => (
                              <EventCardButton
                                key={ev.id}
                                event={ev}
                                conflict={conflicts.get(ev.id)}
                                onSelect={() => onSelectEvent(ev)}
                              />
                            ))}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )
            })}
          </div>
        </div>
      )
    }

    return (
      <div className="glass-surface overflow-hidden rounded-3xl">
        <div className="overflow-x-auto">
          <div className="grid min-w-[780px] grid-cols-7 divide-x divide-slate-200/75">
            {week.days.map((dateIso, idx) => {
              const hdr = formatShortDayHeader(dateIso)
              const isToday = dateIso === todayIso
              const isFriday = idx === 6
              const isHoliday = holidaySet.has(dateIso)
              const dayEvents = filterEventsForDate(events, dateIso)
              const clusters = clusterOverlappingEvents(dayEvents)

              return (
                <div
                  key={dateIso}
                  className={`flex min-h-[360px] min-w-0 flex-col transition-colors ${
                    isToday
                      ? 'bg-brand-50/25'
                      : isFriday
                        ? 'bg-slate-50/75'
                        : 'bg-white/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectDay(dateIso)}
                    className={`group relative flex cursor-pointer flex-col items-center justify-center gap-1 border-b border-slate-200/80 px-2 py-3 text-center transition ${
                      isToday
                        ? 'bg-brand-50/60 hover:bg-brand-50/90'
                        : isFriday
                          ? 'bg-slate-100/60 hover:bg-slate-100/90'
                          : 'bg-slate-50/75 hover:bg-white/95'
                    }`}
                  >
                    {isToday && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 h-[2.5px] bg-brand-600"
                      />
                    )}
                    <span
                      className={`text-[10.5px] font-bold uppercase tracking-[0.14em] ${
                        isToday
                          ? 'text-brand-700'
                          : isFriday
                            ? 'text-slate-400'
                            : 'text-slate-500'
                      }`}
                    >
                      {hdr.weekdayShort}
                    </span>
                    <span
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-full font-mono text-[15px] font-semibold tabular-nums transition ${
                        isToday
                          ? 'bg-navy-950 text-white shadow-sm ring-4 ring-brand-500/15'
                          : isFriday
                            ? 'text-slate-500 group-hover:bg-slate-200/70'
                            : 'text-navy-950 group-hover:bg-slate-200/65'
                      }`}
                    >
                      {hdr.dayNum}
                    </span>
                    <div className="flex h-4 items-center justify-center">
                      {isHoliday ? (
                        <span className="rounded-full border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-[9.5px] font-semibold text-amber-900">
                          Holiday
                        </span>
                      ) : isFriday ? (
                        <span className="text-[10px] font-medium text-slate-400">Off day</span>
                      ) : isToday ? (
                        <span className="text-[10px] font-semibold text-brand-700">Today</span>
                      ) : dayEvents.length > 0 ? (
                        <span className="font-mono text-[10px] tabular-nums text-slate-400">
                          {dayEvents.length} {dayEvents.length === 1 ? 'class' : 'items'}
                        </span>
                      ) : null}
                    </div>
                  </button>

                  <div className="flex-1 space-y-2 p-2.5">
                    {dayEvents.length === 0 ? (
                      <div className="flex h-full min-h-[120px] items-center justify-center">
                        <span className="text-[11px] font-medium text-slate-300">
                          {isHoliday ? 'Holiday' : isFriday ? 'No lectures' : 'Clear'}
                        </span>
                      </div>
                    ) : (
                      clusters.map((cluster) => (
                        <div
                          key={cluster.events.map((e) => e.id).join('-')}
                          className={
                            cluster.events.length > 1
                              ? 'grid grid-cols-1 gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/40 p-1'
                              : 'block'
                          }
                        >
                          {cluster.events.map((ev) => (
                            <EventCardButton
                              key={ev.id}
                              event={ev}
                              conflict={conflicts.get(ev.id)}
                              compact
                              onSelect={() => onSelectEvent(ev)}
                            />
                          ))}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    )
  }

  // Month view (Saturday-aligned): compact interactive dot grid on mobile + detailed 7-col grid on md+
  const month = getMonthGridDays(anchorDateIso)
  const weekdayHeaders = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']
  const activeMobileDay = month.days.includes(mobileMonthDay) ? mobileMonthDay : anchorDateIso
  const mobileDayEvents = filterEventsForDate(events, activeMobileDay)

  return (
    <>
      {/* Compact mobile Month view (zero horizontal scrolling on phones) */}
      <div className="space-y-3 md:hidden">
        <div className="glass-surface overflow-hidden rounded-2xl p-3">
          <div className="grid grid-cols-7 text-center">
            {weekdayHeaders.map((wd) => (
              <div key={wd} className="py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {wd}
              </div>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {month.days.map((dateIso) => {
              const dMonth = Number(dateIso.slice(5, 7)) - 1
              const inCurrentMonth = dMonth === month.monthIndex
              const dayNum = Number(dateIso.slice(8, 10))
              const isToday = dateIso === todayIso
              const isSelected = dateIso === activeMobileDay
              const dayEvents = filterEventsForDate(events, dateIso)
              const hasLecture = dayEvents.some((e) => e.category === 'lecture')
              const hasGroup = dayEvents.some((e) => e.category === 'study-group')

              return (
                <button
                  key={dateIso}
                  type="button"
                  onClick={() => setMobileMonthDay(dateIso)}
                  className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center rounded-xl text-xs font-semibold transition ${
                    isSelected
                      ? 'bg-navy-950 text-white shadow-xs'
                      : isToday
                        ? 'bg-brand-100 text-brand-900'
                        : inCurrentMonth
                          ? 'text-navy-950 hover:bg-white/70'
                          : 'text-slate-400'
                  }`}
                >
                  <span>{dayNum}</span>
                  <span className="mt-0.5 flex h-1.5 items-center gap-0.5" aria-hidden="true">
                    {hasLecture && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isSelected ? 'bg-sky-300' : 'bg-sky-600'
                        }`}
                      />
                    )}
                    {hasGroup && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isSelected ? 'bg-violet-300' : 'bg-violet-600'
                        }`}
                      />
                    )}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Selected-day agenda list under compact mobile month grid */}
        <div className="glass-surface rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-navy-950">
              {formatBaghdadLongDate(activeMobileDay)}
            </h3>
            <button
              type="button"
              onClick={() => onSelectDay(activeMobileDay)}
              className="cursor-pointer text-xs font-semibold text-brand-700 hover:underline"
            >
              Day view →
            </button>
          </div>
          {mobileDayEvents.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No activities scheduled on this date.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {mobileDayEvents.map((ev) => (
                <EventCardButton
                  key={ev.id}
                  event={ev}
                  conflict={conflicts.get(ev.id)}
                  onSelect={() => onSelectEvent(ev)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Desktop & tablet detailed Month grid */}
      <div className="glass-surface hidden overflow-hidden rounded-3xl md:block">
        <div className="min-w-[640px] overflow-x-auto">
          <div className="grid grid-cols-7 border-b border-slate-200/80 bg-slate-50/80">
            {weekdayHeaders.map((wd) => (
              <div
                key={wd}
                className="px-3 py-2.5 text-center text-[10.5px] font-bold uppercase tracking-[0.14em] text-slate-500"
              >
                {wd}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-200/75">
            {month.days.map((dateIso, idx) => {
              const dMonth = Number(dateIso.slice(5, 7)) - 1
              const inCurrentMonth = dMonth === month.monthIndex
              const dayNum = Number(dateIso.slice(8, 10))
              const isToday = dateIso === todayIso
              const isHoliday = holidaySet.has(dateIso)
              const isFriday = idx % 7 === 6
              const dayEvents = filterEventsForDate(events, dateIso)

              return (
                <div
                  key={dateIso}
                  className={`min-h-[118px] p-2.5 transition-colors ${
                    isToday
                      ? 'bg-brand-50/35'
                      : !inCurrentMonth
                        ? 'bg-slate-50/80 text-slate-400'
                        : isFriday
                          ? 'bg-slate-50/45'
                          : 'bg-white/90 hover:bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => onSelectDay(dateIso)}
                      className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full font-mono text-xs font-semibold tabular-nums transition ${
                        isToday
                          ? 'bg-navy-950 text-white shadow-xs ring-2 ring-brand-500/25'
                          : inCurrentMonth
                            ? 'text-navy-950 hover:bg-slate-100'
                            : 'text-slate-400 hover:bg-slate-100'
                      }`}
                    >
                      {dayNum}
                    </button>
                    {isHoliday && (
                      <span className="rounded-full border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-[9.5px] font-semibold tracking-wide text-amber-900">
                        Holiday
                      </span>
                    )}
                  </div>

                  <div className="mt-2 space-y-1">
                    {dayEvents.slice(0, 3).map((ev) => {
                      const isLecture = ev.category === 'lecture'
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => onSelectEvent(ev)}
                          className={`block w-full cursor-pointer truncate rounded-md border-l-2 px-1.5 py-1 text-left text-[11px] font-medium transition ${
                            isLecture
                              ? 'border-l-brand-600 bg-brand-50/80 text-navy-950 hover:bg-brand-100/80'
                              : 'border-l-indigo-600 bg-indigo-50/80 text-indigo-950 hover:bg-indigo-100/80'
                          }`}
                        >
                          <span className="font-mono text-[10px] tabular-nums text-slate-600">
                            {ev.startTime}
                          </span>{' '}
                          {isLecture ? ev.moduleCode || ev.title : ev.title}
                        </button>
                      )
                    })}
                    {dayEvents.length > 3 && (
                      <button
                        type="button"
                        onClick={() => onSelectDay(dateIso)}
                        className="block w-full cursor-pointer pl-1 text-left text-[10.5px] font-semibold text-brand-700 hover:underline"
                      >
                        +{dayEvents.length - 3} more
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </>
  )
}
