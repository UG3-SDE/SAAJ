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
    <div className="glass-surface space-y-3 rounded-2xl p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Period navigation */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous period"
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-slate-700 hover:bg-white hover:text-navy-950 sm:min-h-[36px] sm:min-w-[36px]"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={onToday}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full px-3 text-xs font-semibold text-navy-950 hover:bg-white sm:min-h-[36px]"
            >
              Today
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next period"
              className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-slate-700 hover:bg-white hover:text-navy-950 sm:min-h-[36px] sm:min-w-[36px]"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <h2 className="text-base font-semibold tracking-tight text-navy-950 sm:text-lg">
            {periodLabel}
          </h2>

          <label className="relative inline-flex items-center">
            <span className="sr-only">Jump to date</span>
            <CalendarIcon
              size={14}
              className="pointer-events-none absolute left-2.5 text-slate-400"
            />
            <input
              type="date"
              aria-label="Jump to date"
              value={anchorDateIso}
              onChange={(e) => {
                if (e.target.value) onAnchorDateChange(e.target.value)
              }}
              className="min-h-[40px] sm:min-h-0 rounded-full border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-base sm:text-xs font-medium text-slate-700 focus:border-brand-500 focus:bg-white focus:outline-none"
            />
          </label>
        </div>

        {/* View switcher */}
        <div
          role="group"
          aria-label="Calendar view"
          className="grid w-full grid-cols-4 rounded-full border border-slate-200 bg-slate-100/80 p-1 sm:inline-flex sm:w-auto sm:self-start"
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
                    ? 'bg-navy-950 text-white shadow-xs'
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
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Event categories">
          <button
            type="button"
            aria-pressed={lecturesOn}
            onClick={() => onToggleCategory('lecture')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
              lecturesOn
                ? 'border-sky-300 bg-sky-50 text-sky-950'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
            }`}
          >
            <BookOpen size={13} />
            Lectures
          </button>
          <button
            type="button"
            aria-pressed={groupsOn}
            onClick={() => onToggleCategory('study-group')}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
              groupsOn
                ? 'border-violet-300 bg-violet-50 text-violet-950'
                : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
            }`}
          >
            <Users size={13} />
            Study groups
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenPlanner && (
            <button
              type="button"
              onClick={onOpenPlanner}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-950 hover:bg-emerald-100"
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
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-navy-950 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download size={13} />
            Export .ics
          </button>
        </div>
      </div>
    </div>
  )
}
