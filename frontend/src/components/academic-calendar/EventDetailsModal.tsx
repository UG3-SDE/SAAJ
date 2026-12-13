import { useRef } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Clock,
  MapPin,
  User,
  Users,
  X,
} from 'lucide-react'
import {
  formatBaghdadLongDate,
  type AcademicEvent,
  type EventConflictInfo,
} from '../../lib/academic-calendar'
import ModalPortal, { useModalAccessibility } from '../ModalPortal'
import { btnCls } from '../ui'

interface EventDetailsModalProps {
  event: AcademicEvent | null
  conflict?: EventConflictInfo
  onClose: () => void
}

const STATUS_LABELS: Record<AcademicEvent['status'], { label: string; cls: string }> = {
  'in-progress': { label: 'In progress', cls: 'bg-brand-100 text-brand-800' },
  upcoming: { label: 'Upcoming', cls: 'bg-slate-100 text-slate-700' },
  completed: { label: 'Completed', cls: 'bg-slate-100 text-slate-500' },
  cancelled: { label: 'Cancelled', cls: 'bg-rose-100 text-rose-800' },
  archived: { label: 'Archived', cls: 'bg-slate-200 text-slate-600' },
}

export default function EventDetailsModal({
  event,
  conflict,
  onClose,
}: EventDetailsModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)

  useModalAccessibility({
    open: Boolean(event),
    onClose,
    containerRef: dialogRef,
    initialFocusRef: closeBtnRef,
  })

  if (!event) return null

  const isLecture = event.category === 'lecture'
  const statusInfo = STATUS_LABELS[event.status]
  const timeText = event.endTime
    ? `${event.startTime}–${event.endTime}`
    : `${event.startTime} (end time not specified)`

  return (
    <ModalPortal open={Boolean(event)}>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-md"
        role="dialog"
        aria-modal="true"
        aria-labelledby="academic-event-details-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose()
        }}
      >
        <div
          ref={dialogRef}
          className="glass-modal-light flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl"
        >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  isLecture
                    ? 'bg-sky-100 text-sky-900'
                    : 'bg-violet-100 text-violet-900'
                }`}
              >
                {isLecture ? <BookOpen size={12} /> : <Users size={12} />}
                {isLecture ? 'Lecture' : 'Study group'}
              </span>
              {event.moduleCode && (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                  {event.moduleCode}
                </span>
              )}
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusInfo.cls}`}
              >
                {statusInfo.label}
              </span>
            </div>
            <h2
              id="academic-event-details-title"
              className="mt-2 text-lg font-semibold leading-snug text-navy-950"
            >
              {event.title}
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close event details"
            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-navy-950"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5 text-sm text-slate-700">
          {conflict && (
            <div
              className={`flex items-start gap-2.5 rounded-2xl border p-3 text-xs ${
                conflict.kind === 'confirmed'
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <p>
                {conflict.kind === 'confirmed'
                  ? 'Confirmed scheduling conflict with another activity in your personal calendar.'
                  : 'Possible overlap with another activity. Study group end times are not specified, so actual duration may vary.'}
              </p>
            </div>
          )}

          {event.provisional && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              Provisional weekly occurrence — official semester start and end dates are not
              configured yet.
            </div>
          )}

          <dl className="grid gap-3 text-sm">
            <div className="flex items-start gap-2.5">
              <CalendarDays size={16} className="mt-0.5 shrink-0 text-slate-400" />
              <div>
                <dt className="text-xs font-medium text-slate-500">Date</dt>
                <dd className="font-medium text-navy-950">
                  {formatBaghdadLongDate(event.dateIso)}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Clock size={16} className="mt-0.5 shrink-0 text-slate-400" />
              <div>
                <dt className="text-xs font-medium text-slate-500">Time (Asia/Baghdad)</dt>
                <dd className="font-medium text-navy-950">{timeText}</dd>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <MapPin size={16} className="mt-0.5 shrink-0 text-slate-400" />
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  {isLecture ? 'Room' : 'Meeting location'}
                </dt>
                <dd className="font-medium text-navy-950">{event.location}</dd>
              </div>
            </div>

            {isLecture ? (
              <>
                {event.meta.instructor && (
                  <div className="flex items-start gap-2.5">
                    <User size={16} className="mt-0.5 shrink-0 text-slate-400" />
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Instructor</dt>
                      <dd className="font-medium text-navy-950">{event.meta.instructor}</dd>
                    </div>
                  </div>
                )}
                {(event.meta.departmentCode || event.meta.level || event.meta.major) && (
                  <div className="flex items-start gap-2.5">
                    <BookOpen size={16} className="mt-0.5 shrink-0 text-slate-400" />
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Cohort & section</dt>
                      <dd className="font-medium text-navy-950">
                        {[event.meta.departmentCode, event.meta.level, event.meta.major]
                          .filter(Boolean)
                          .join(' · ')}
                      </dd>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                {event.meta.topic && (
                  <div className="flex items-start gap-2.5">
                    <BookOpen size={16} className="mt-0.5 shrink-0 text-slate-400" />
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Topic</dt>
                      <dd className="font-medium text-navy-950">{event.meta.topic}</dd>
                    </div>
                  </div>
                )}
                {event.meta.organizerName && (
                  <div className="flex items-start gap-2.5">
                    <User size={16} className="mt-0.5 shrink-0 text-slate-400" />
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Organizer</dt>
                      <dd className="font-medium text-navy-950">
                        {event.meta.organizerName}
                        {event.meta.isOrganizer ? ' (You)' : ''}
                      </dd>
                    </div>
                  </div>
                )}
                {event.meta.memberCount != null && event.meta.capacity != null && (
                  <div className="flex items-start gap-2.5">
                    <Users size={16} className="mt-0.5 shrink-0 text-slate-400" />
                    <div>
                      <dt className="text-xs font-medium text-slate-500">Participation</dt>
                      <dd className="font-medium text-navy-950">
                        {event.meta.memberCount} / {event.meta.capacity} members ·{' '}
                        {event.meta.isOrganizer ? 'Organizer' : 'Member'}
                      </dd>
                    </div>
                  </div>
                )}
              </>
            )}
          </dl>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-navy-950 hover:bg-slate-50"
          >
            Close
          </button>
          <Link to={event.href} onClick={onClose} className={btnCls}>
            {isLecture ? 'Open in Timetable' : 'Open study group'}
            <ArrowRight size={15} />
          </Link>
        </div>
        </div>
      </div>
    </ModalPortal>
  )
}
