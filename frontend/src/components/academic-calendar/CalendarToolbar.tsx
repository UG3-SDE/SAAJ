import {
  BookOpen,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Download,
  Sparkles,
  Users,
} from 'lucide-react'
import type { AcademicEventCategory } from '../../lib/academic-calendar'

export type CalendarViewMode = 'day' | 'week' | 'month' | 'agenda'

interface CalendarToolbarProps {
  view: CalendarViewMode
  onViewChange: (view: CalendarViewMode) => void
  anchorDateIso: string
  onAnchorDateChange: (dateIso: string) => void
  periodLabel: string
  onPrev: () => void
  onNext: () => void
  onToday: () => void
  enabledCategories: Set<AcademicEventCategory>
  onToggleCategory: (cat: AcademicEventCategory) => void
  onExportIcs: () => void
  exportDisabled: boolean
  exportDisabledReason?: string
  onOpenPlanner?: () => void
}

const VIEWS: { id: CalendarViewMode; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'agenda', label: 'Agenda' },
]

export default function CalendarToolbar({
  view,
  onViewChange,
  anchorDateIso,
  onAnchorDateChange,
  periodLabel,
  onPrev,
  onNext,
  onToday,
  enabledCategories,
  onToggleCategory,
  onExportIcs,
  exportDisabled,
  exportDisabledReason,
  onOpenPlanner,
}: CalendarToolbarProps) {
  const lecturesOn = enabledCategories.has('lecture')
  const groupsOn = enabledCategories.has('study-group')

  return (
    <div className="glass-surface space-y-3.5 rounded-3xl p-4 sm:p-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Period navigation */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center rounded-full border border-slate-200/90 bg-slate-100/75 p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous period"
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-slate-600 transition hover:bg-white hover:text-navy-950 hover:shadow-2xs sm:min-h-[34px] sm:min-w-[34px]"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              onClick={onToday}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full px-3 text-xs font-semibold text-navy-950 transition hover:bg-white hover:shadow-2xs sm:min-h-[34px]"
            >
              Today
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next period"
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-slate-600 transition hover:bg-white hover:text-navy-950 hover:shadow-2xs sm:min-h-[34px] sm:min-w-[34px]"
            >
              <ChevronRight size={15} />
            </button>
          </div>

          <h2 className="text-lg font-semibold tracking-tight text-navy-950 sm:text-xl">
            {periodLabel}
          </h2>

          <label className="relative inline-flex items-center">
            <span className="sr-only">Jump to date</span>
            <CalendarIcon
              size={14}
              className="pointer-events-none absolute left-3 text-slate-400"
            />
            <input
              type="date"
              aria-label="Jump to date"
              value={anchorDateIso}
              onChange={(e) => {
                if (e.target.value) onAnchorDateChange(e.target.value)
              }}
              className="min-h-[40px] sm:min-h-0 rounded-full border border-slate-200/90 bg-white/90 py-1.5 pl-8.5 pr-3 font-mono text-base sm:text-xs font-medium text-slate-700 shadow-2xs transition hover:border-slate-300 focus:border-brand-600 focus:bg-white focus:outline-none"
            />
          </label>
        </div>

        {/* View switcher */}
        <div
          role="group"
          aria-label="Calendar view"
          className="grid w-full grid-cols-4 rounded-full border border-slate-200/90 bg-slate-100/80 p-1 shadow-inner sm:inline-flex sm:w-auto sm:self-start"
        >
          {VIEWS.map((v) => {
            const active = view === v.id
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={active}
                onClick={() => onViewChange(v.id)}
                className={`min-h-[38px] sm:min-h-0 cursor-pointer rounded-full px-2.5 py-1.5 text-xs font-semibold transition sm:px-3.5 ${
                  active
                    ? 'bg-navy-950 text-white shadow-sm'
                    : 'text-slate-600 hover:text-navy-950'
                }`}
              >
                {v.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Category filters + actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3.5">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Event categories">
          <button
            type="button"
            aria-pressed={lecturesOn}
            onClick={() => onToggleCategory('lecture')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              lecturesOn
                ? 'border-brand-300 bg-brand-50/90 text-navy-950 shadow-2xs'
                : 'border-slate-200 bg-white/80 text-slate-500 hover:bg-white hover:text-slate-800'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${lecturesOn ? 'bg-brand-600' : 'bg-slate-300'}`}
            />
            <BookOpen size={13} />
            Lectures
          </button>
          <button
            type="button"
            aria-pressed={groupsOn}
            onClick={() => onToggleCategory('study-group')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              groupsOn
                ? 'border-indigo-300 bg-indigo-50/90 text-indigo-950 shadow-2xs'
                : 'border-slate-200 bg-white/80 text-slate-500 hover:bg-white hover:text-slate-800'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${groupsOn ? 'bg-indigo-600' : 'bg-slate-300'}`}
            />
            <Users size={13} />
            Study groups
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenPlanner && (
            <button
              type="button"
              onClick={onOpenPlanner}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-navy-950 px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-navy-800 active:scale-[0.98]"
            >
              <Sparkles size={13} />
              Plan study group
            </button>
          )}
          <button
            type="button"
            onClick={onExportIcs}
            disabled={exportDisabled}
            title={exportDisabled ? exportDisabledReason : 'Export visible range as .ics'}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-3.5 py-1.5 text-xs font-semibold text-navy-950 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download size={13} />
            Export .ics
          </button>
        </div>
      </div>
    </div>
  )
}
