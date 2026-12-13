import type { LectureSession, SavedCohort, ScheduleMeta } from './types'

const LEGACY_SHARED_KEY = 'ukh.timetable.cohort'
const ACCOUNT_KEY_PREFIX = 'ukh.timetable.cohort.v2.'

function storageKeyForUser(userId?: string | null): string | null {
  const trimmed = userId?.trim()
  return trimmed ? `${ACCOUNT_KEY_PREFIX}${trimmed}` : null
}

/** Removes the legacy un-scoped storage key so preferences never leak across accounts. */
export function purgeLegacySharedCohort(): void {
  try {
    window.localStorage.removeItem(LEGACY_SHARED_KEY)
  } catch {
    // Ignore storage access errors
  }
}

export function loadSavedCohort(userId?: string | null): SavedCohort | null {
  purgeLegacySharedCohort()
  const key = storageKeyForUser(userId)
  if (!key) return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SavedCohort>
    if (typeof parsed.department !== 'string' || !parsed.department) return null
    return {
      department: parsed.department,
      level: typeof parsed.level === 'string' ? parsed.level : '',
      major: typeof parsed.major === 'string' ? parsed.major : '',
    }
  } catch {
    return null
  }
}

export function saveCohort(cohort: SavedCohort, userId?: string | null): void {
  purgeLegacySharedCohort()
  const key = storageKeyForUser(userId)
  if (!key) return
  try {
    window.localStorage.setItem(key, JSON.stringify(cohort))
  } catch {
    // Ignore quota or private-mode errors
  }
}

export function clearSavedCohort(userId?: string | null): void {
  purgeLegacySharedCohort()
  const key = storageKeyForUser(userId)
  if (!key) return
  try {
    window.localStorage.removeItem(key)
  } catch {
    // Ignore storage errors
  }
}

export interface ValidatedCohortResult {
  cohort: SavedCohort
  invalidReason: string | null
}

/**
 * Validates a cohort selection (from URL params or saved preferences) against active timetable
 * metadata, gracefully downgrading invalid levels/majors and returning an explanation when invalid.
 */
export function validateCohortAgainstMeta(
  cohort: SavedCohort,
  meta: ScheduleMeta,
): ValidatedCohortResult {
  if (!cohort.department) {
    return { cohort: { department: '', level: '', major: '' }, invalidReason: null }
  }
  const dept = meta.departments.find(
    (d) => d.code.toLowerCase() === cohort.department.trim().toLowerCase(),
  )
  if (!dept) {
    return {
      cohort: { department: '', level: '', major: '' },
      invalidReason: `Department "${cohort.department}" is not in the current timetable.`,
    }
  }
  if (!cohort.level) {
    return { cohort: { department: dept.code, level: '', major: '' }, invalidReason: null }
  }
  const lvl = dept.levels.find((l) => l.level.toLowerCase() === cohort.level.trim().toLowerCase())
  if (!lvl) {
    return {
      cohort: { department: dept.code, level: '', major: '' },
      invalidReason: `Academic level "${cohort.level}" is not available under ${dept.code}.`,
    }
  }
  if (!cohort.major) {
    return { cohort: { department: dept.code, level: lvl.level, major: '' }, invalidReason: null }
  }
  const maj = lvl.majors.find((m) => m.toLowerCase() === cohort.major.trim().toLowerCase())
  if (!maj) {
    return {
      cohort: { department: dept.code, level: lvl.level, major: '' },
      invalidReason: `Section "${cohort.major}" is not available under ${dept.code} ${lvl.level}.`,
    }
  }
  return {
    cohort: { department: dept.code, level: lvl.level, major: maj },
    invalidReason: null,
  }
}

/**
 * Replaces previously pinned session IDs for the given module code with the newly selected
 * section's session IDs, while preserving pinned sessions belonging to other courses.
 */
export function replacePinnedSectionForModule(
  currentPinnedIds: readonly string[],
  targetModuleCode: string,
  newSessionIds: readonly string[],
  knownSessions: readonly LectureSession[],
): string[] {
  const normalizedCode = targetModuleCode.trim().toLowerCase()
  const moduleSessionIds = new Set<string>()
  for (const s of knownSessions) {
    if (s.moduleCode.trim().toLowerCase() === normalizedCode) {
      moduleSessionIds.add(s.id)
    }
  }
  const preserved = currentPinnedIds.filter((id) => !moduleSessionIds.has(id))
  return [...new Set([...preserved, ...newSessionIds])]
}

/**
 * Removes pinned session IDs belonging to the specified module code while keeping other pins intact.
 */
export function removePinnedModule(
  currentPinnedIds: readonly string[],
  targetModuleCode: string,
  knownSessions: readonly LectureSession[],
): string[] {
  const normalizedCode = targetModuleCode.trim().toLowerCase()
  const moduleSessionIds = new Set<string>()
  for (const s of knownSessions) {
    if (s.moduleCode.trim().toLowerCase() === normalizedCode) {
      moduleSessionIds.add(s.id)
    }
  }
  return currentPinnedIds.filter((id) => !moduleSessionIds.has(id))
}
