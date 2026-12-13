import type { AcademicDay, LectureSession } from './types'

export function parseMinutes(hhmm: string | null): number | null {
  if (!hhmm) return null
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim())
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

/**
 * Two rows represent the same shared/cross-listed lecture (e.g., same room & time for CS and SE)
 * rather than two conflicting lectures if they occupy the exact same day, time, and room
 * and share a module code or module name.
 */
function isSharedIdenticalLecture(a: LectureSession, b: LectureSession): boolean {
  if (a.day !== b.day || a.startTime !== b.startTime || a.endTime !== b.endTime) return false
  if (a.room && b.room && a.room.trim().toLowerCase() !== b.room.trim().toLowerCase()) return false
  const sameCode =
    Boolean(a.moduleCode && b.moduleCode) &&
    a.moduleCode.trim().toLowerCase() === b.moduleCode.trim().toLowerCase()
  const sameName = a.moduleName.trim().toLowerCase() === b.moduleName.trim().toLowerCase()
  return sameCode || sameName
}

/**
 * Returns the set of session IDs that genuinely overlap in time on the same day.
 * - Ignores by-appointment modules and adjacent non-overlapping slots (`end === next.start`).
 * - Ignores shared/cross-listed lectures that meet in the same room at the exact same time.
 */
export function detectScheduleConflicts(sessions: readonly LectureSession[]): Set<string> {
  const conflicts = new Set<string>()
  const byDay = new Map<AcademicDay, Array<{ session: LectureSession; start: number; end: number }>>()

  for (const s of sessions) {
    if (s.byAppointment || !s.day) continue
    const start = parseMinutes(s.startTime)
    const end = parseMinutes(s.endTime)
    if (start === null || end === null || end <= start) continue
    const bucket = byDay.get(s.day) ?? []
    bucket.push({ session: s, start, end })
    byDay.set(s.day, bucket)
  }

  for (const bucket of byDay.values()) {
    bucket.sort((a, b) => a.start - b.start || a.end - b.end)
    for (let i = 0; i < bucket.length; i++) {
      for (let j = i + 1; j < bucket.length; j++) {
        if (bucket[j].start < bucket[i].end) {
          if (!isSharedIdenticalLecture(bucket[i].session, bucket[j].session)) {
            conflicts.add(bucket[i].session.id)
            conflicts.add(bucket[j].session.id)
          }
        } else {
          break
        }
      }
    }
  }

  return conflicts
}

export interface AmbiguousCourseSection {
  cohortKey: string
  department: string
  level: string
  major: string
  label: string
  sessionIds: string[]
}

export interface AmbiguousCourseGroup {
  moduleCode: string
  moduleName: string
  sections: AmbiguousCourseSection[]
}

/**
 * Detects enrolled courses in a `My Courses` result set that appear across multiple distinct
 * sections (e.g., when the student has not yet saved their primary cohort or pinned a section).
 */
export function findAmbiguousMultiSectionModules(
  sessions: readonly LectureSession[],
): AmbiguousCourseGroup[] {
  const byModule = new Map<
    string,
    {
      moduleCode: string
      moduleName: string
      sections: Map<string, Omit<AmbiguousCourseSection, 'cohortKey'>>
    }
  >()

  for (const s of sessions) {
    if (!s.moduleCode || s.moduleCode.toLowerCase() === 'tba') continue
    const modKey = s.moduleCode.trim().toLowerCase()
    const cohortKey = `${s.departmentCode}|${s.level}|${s.major}`
    const label = `${s.departmentCode} · ${s.level}${s.major ? ` · ${s.major}` : ''}`
    let entry = byModule.get(modKey)
    if (!entry) {
      entry = { moduleCode: s.moduleCode, moduleName: s.moduleName, sections: new Map() }
      byModule.set(modKey, entry)
    }
    const sec = entry.sections.get(cohortKey) ?? {
      department: s.departmentCode,
      level: s.level,
      major: s.major,
      label,
      sessionIds: [],
    }
    sec.sessionIds.push(s.id)
    entry.sections.set(cohortKey, sec)
  }

  const ambiguous: AmbiguousCourseGroup[] = []
  for (const entry of byModule.values()) {
    if (entry.sections.size > 1) {
      ambiguous.push({
        moduleCode: entry.moduleCode,
        moduleName: entry.moduleName,
        sections: [...entry.sections.entries()].map(([cohortKey, v]) => ({
          cohortKey,
          ...v,
        })),
      })
    }
  }
  return ambiguous.sort((a, b) => a.moduleCode.localeCompare(b.moduleCode))
}
