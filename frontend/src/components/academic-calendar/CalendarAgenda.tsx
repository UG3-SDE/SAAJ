import { AlertTriangle, BookOpen, Clock, MapPin, Users } from 'lucide-react'
import {
  formatBaghdadLongDate,
  type AcademicEvent,
  type EventConflictInfo,
} from '../../lib/academic-calendar'

interface CalendarAgendaProps {
  events: AcademicEvent[]
  conflicts: Map<string, EventConflictInfo>
  todayIso: string
  onSelectEvent: (event: AcademicEvent) => void
}

export default function CalendarAgenda({
  events,
  conflicts,
  todayIso,
  onSelectEvent,
}: CalendarAgendaProps) {
  if (events.length === 0) {
    return (
      <div className="glass-surface rounded-2xl p-8 text-center">
        <p className="text-sm font-semibold text-navy-950">
          No activities scheduled in this range
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Try selecting another date range, enabling both categories, or configuring your courses in
          the Timetable.
        </p>
      </div>
    )
  }

  const grouped = new Map<string, AcademicEvent[]>()
  for (const ev of events) {
    const list = grouped.get(ev.dateIso) ?? []
    list.push(ev)
    grouped.set(ev.dateIso, list)
  }

  return (
    <div className="space-y-4" aria-label="Academic calendar agenda">
      {Array.from(grouped.entries()).map(([dateIso, items]) => {
        const isToday = dateIso === todayIso
        return (
          <section
            key={dateIso}
            className="glass-surface overflow-hidden rounded-2xl"
          >
            <header
              className={`flex items-center justify-between px-4 py-3 ${
                isToday ? 'bg-navy-950 text-white' : 'border-b border-slate-100 bg-slate-50'
              }`}
            >
              <h3 className="text-sm font-semibold">
                {formatBaghdadLongDate(dateIso)}
                {isToday ? ' · Today' : ''}
              </h3>
              <span
                className={`text-xs font-medium ${isToday ? 'text-sky-200' : 'text-slate-500'}`}
              >
                {items.length} {items.length === 1 ? 'activity' : 'activities'}
              </span>
            </header>

            <div className="divide-y divide-slate-100">
              {items.map((ev) => {
                const isLecture = ev.category === 'lecture'
                const conflict = conflicts.get(ev.id)
                const isCancelled = ev.status === 'cancelled' || ev.status === 'archived'
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onSelectEvent(ev)}
                    className="flex w-full cursor-pointer items-start gap-3.5 px-4 py-3.5 text-left transition hover:bg-slate-50"
                  >
                    <div className="w-16 shrink-0 pt-0.5 font-mono text-xs font-semibold text-navy-950">
                      <div>{ev.startTime}</div>
                      <div className="text-[11px] font-normal text-slate-500">
                        {ev.endTime ?? 'Start'}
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
                        {ev.moduleCode && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                            {ev.moduleCode}
                          </span>
                        )}
                        {isCancelled && (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-800">
                            {ev.status === 'cancelled' ? 'Cancelled' : 'Archived'}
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
                        className={`mt-1 text-sm font-semibold text-navy-950 ${
                          isCancelled ? 'line-through' : ''
                        }`}
                      >
                        {ev.title}
                      </p>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={12} className="text-slate-400" />
                          {ev.location}
                        </span>
                        {!isLecture && ev.durationCertainty === 'unknown' && (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Clock size={11} />
                            End time not specified
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
