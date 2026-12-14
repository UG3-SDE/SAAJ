import { apiRequest, type PageResponse } from '../api'
import type {
  LectureSession,
  ScheduleFilters,
  ScheduleMeta,
  TimetablePreferences,
} from './types'

const DEFAULT_MULTI_PAGE_SIZE = 200
const MAX_MULTI_PAGE_COUNT = 20

export function fetchScheduleMeta(signal?: AbortSignal): Promise<ScheduleMeta> {
  return apiRequest<ScheduleMeta>('/api/schedules/meta', { signal })
}

export function fetchSchedules(
  filters: ScheduleFilters = {},
  signal?: AbortSignal,
): Promise<PageResponse<LectureSession>> {
  const params = new URLSearchParams()
  if (filters.mine) params.set('mine', 'true')
  if (filters.department) params.set('department', filters.department)
  if (filters.level) params.set('level', filters.level)
  if (filters.major) params.set('major', filters.major)
  if (filters.day) params.set('day', filters.day)
  if (filters.search?.trim()) params.set('search', filters.search.trim())
  if (filters.page !== undefined) params.set('page', String(filters.page))
  if (filters.size !== undefined) params.set('size', String(filters.size))

  const qs = params.toString()
  return apiRequest<PageResponse<LectureSession>>(qs ? `/api/schedules?${qs}` : '/api/schedules', {
    signal,
  })
}

/**
 * Retrieves all bounded pages for the given schedule filter (e.g., for complete `.ics` exports,
 * accurate conflict detection, or full cohort free-slot planning), deduplicating by session ID.
 */
export async function fetchAllSchedules(
  filters: Omit<ScheduleFilters, 'page' | 'size'> = {},
  signal?: AbortSignal,
  pageSize = DEFAULT_MULTI_PAGE_SIZE,
): Promise<{ items: LectureSession[]; truncated: boolean }> {
  const seen = new Set<string>()
  const collected: LectureSession[] = []

  for (let page = 0; page < MAX_MULTI_PAGE_COUNT; page++) {
    const res = await fetchSchedules({ ...filters, page, size: pageSize }, signal)
    for (const item of res.items) {
      if (!seen.has(item.id)) {
        seen.add(item.id)
        collected.push(item)
      }
    }
    if (!res.hasMore) {
      return { items: collected, truncated: false }
    }
  }

  return { items: collected, truncated: true }
}

export function fetchTimetablePreferences(signal?: AbortSignal): Promise<TimetablePreferences> {
  return apiRequest<TimetablePreferences>('/api/schedules/preferences', { signal })
}

export function saveTimetablePreferences(
  input: {
    department: string
    level: string
    major: string
    pinnedSessionIds?: string[]
  },
  signal?: AbortSignal,
): Promise<TimetablePreferences> {
  return apiRequest<TimetablePreferences>('/api/schedules/preferences', {
    method: 'PUT',
    body: {
      department: input.department,
      level: input.level,
      major: input.major,
      pinnedSessionIds: input.pinnedSessionIds?.map((id) => Number(id)),
    },
    signal,
  })
}

export function clearTimetablePreferences(signal?: AbortSignal): Promise<void> {
  return apiRequest<void>('/api/schedules/preferences', {
    method: 'DELETE',
    signal,
  })
}
