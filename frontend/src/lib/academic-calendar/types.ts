export type AcademicEventCategory =
  | 'lecture'
  | 'study-group'
  | 'club-event'
  | 'deadline'
  | 'exam'
  | 'holiday'

export type AcademicEventStatus =
  | 'completed'
  | 'in-progress'
  | 'upcoming'
  | 'cancelled'
  | 'archived'

export type DurationCertainty = 'confirmed' | 'unknown'

export interface AcademicEventMeta {
  instructor?: string
  departmentCode?: string
  departmentName?: string
  level?: string
  major?: string
  credits?: string
  topic?: string
  organizerName?: string
  memberCount?: number
  capacity?: number
  isOrganizer?: boolean
  isMember?: boolean
  clubName?: string | null
}

/**
 * Unified, provider-agnostic academic event model shared by My Day and Academic Calendar.
 * Designed to accommodate future providers (club events, deadlines, exams) without rewriting consumers.
 */
export interface AcademicEvent {
  /** Stable occurrence identifier (e.g., `lecture-12-2026-12-13` or `study-group-42`). */
  id: string
  /** Underlying entity ID from the source API. */
  sourceId: string
  sourceType: 'lecture-session' | 'study-group' | 'future-provider'
  category: AcademicEventCategory
  title: string
  moduleCode?: string
  /** Calendar date in Asia/Baghdad (`YYYY-MM-DD`). */
  dateIso: string
  /** Start wall-clock time in Asia/Baghdad (`HH:mm`). */
  startTime: string
  /** End wall-clock time in Asia/Baghdad (`HH:mm`), or `null` when source does not supply an end time. */
  endTime: string | null
  startMs: number
  endMs: number | null
  durationCertainty: DurationCertainty
  location: string
  status: AcademicEventStatus
  href: string
  /** True when official semester dates are unconfigured and lecture occurrence is provisional. */
  provisional: boolean
  meta: AcademicEventMeta
}

export type ConflictKind = 'confirmed' | 'possible'

export interface EventConflictInfo {
  kind: ConflictKind
  withIds: string[]
}

export interface TimelineGap {
  id: string
  dateIso: string
  startTime: string
  endTime: string
  durationMinutes: number
  beforeTitle: string
  afterTitle: string
  datetimeLocal: string
  /** True if the preceding event has an unknown duration (e.g., study group), so gap is estimated. */
  hasUnknownDurationNeighbor: boolean
}

export interface DailySummary {
  lectureCount: number
  studyGroupCount: number
  remainingCount: number
  estimatedFreeMinutes: number
  hasUnknownDurations: boolean
}
