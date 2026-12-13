export type AcademicDay = 'Sat' | 'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu'

export const ACADEMIC_DAYS: readonly AcademicDay[] = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu']

export const DAY_LABELS: Record<AcademicDay, string> = {
  Sat: 'Saturday',
  Sun: 'Sunday',
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
}

export interface TermConfig {
  code: string
  label: string
  academicYear: string
  semester: string
  version: string
  startsOn: string | null
  endsOn: string | null
  holidays: string[]
  datesConfigured: boolean
}

export interface LevelOption {
  level: string
  majors: string[]
}

export interface DepartmentOption {
  code: string
  name: string
  levels: LevelOption[]
}

export interface ScheduleMeta {
  termLabel: string
  term?: TermConfig
  days: AcademicDay[]
  departments: DepartmentOption[]
  totalSessions: number
}

export interface LectureSession {
  id: string
  departmentCode: string
  departmentName: string
  level: string
  major: string
  moduleCode: string
  moduleName: string
  credits: string
  day: AcademicDay | null
  startTime: string | null
  endTime: string | null
  room: string
  moduleLeader: string
  byAppointment: boolean
}

export interface ScheduleFilters {
  mine?: boolean
  department?: string
  level?: string
  major?: string
  day?: string
  search?: string
  page?: number
  size?: number
}

export interface SavedCohort {
  department: string
  level: string
  major: string
}

export interface TimetablePreferences extends SavedCohort {
  pinnedSessionIds: string[]
  outdated: boolean
}

export interface FreeStudySlot {
  id: string
  day: AcademicDay
  dateLabel: string
  startTime: string
  endTime: string
  durationMinutes: number
  context: string
  /** Ready for `<input type="datetime-local">` in Asia/Baghdad wall time (`YYYY-MM-DDTHH:mm`). */
  datetimeLocal: string
  priority: number
}
