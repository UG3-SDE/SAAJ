import type { LectureSession, TermConfig } from '../schedules/types'
import type { StudyGroup } from '../studyGroups'
import { addDaysIso, baghdadIsoToMs, baghdadParts, getAcademicDayForIso } from './dates'
import type { AcademicEvent, AcademicEventStatus } from './types'

function deriveTimeStatus(
  startMs: number,
  endMs: number | null,
  eventDateIso: string,
  nowMs: number,
): AcademicEventStatus {
  if (endMs !== null) {
    if (nowMs >= endMs) return 'completed'
    if (nowMs >= startMs) return 'in-progress'
    return 'upcoming'
  }
  // Unknown duration (study group): never fabricate a 1-hour completion on the same day.
  // Keep status as 'in-progress' (started, end time unknown) on the meeting day, and only
  // mark 'completed' once the meeting date has passed in Asia/Baghdad.
  if (nowMs < startMs) return 'upcoming'
  const todayIso = baghdadParts(nowMs).dateIso
  return eventDateIso < todayIso ? 'completed' : 'in-progress'
}

/**
 * Expands confirmed weekly lecture sessions across `[startIso, endIso]` in Asia/Baghdad.
 * - Strictly respects `term.startsOn`, `term.endsOn`, and verified `term.holidays`.
 * - Skips by-appointment modules and Fridays.
 * - Deduplicates identical shared lectures on the same date/time/room/module.
 * - Marks events `provisional: true` when official semester dates are unconfigured.
 */
export function expandLecturesForRange(
  sessions: readonly LectureSession[],
  startIso: string,
  endIso: string,
  term: TermConfig | null,
  nowMs: number,
): AcademicEvent[] {
  const scheduled = sessions.filter(
    (s) => !s.byAppointment && s.day !== null && s.startTime !== null && s.endTime !== null,
  )
  if (scheduled.length === 0 || startIso > endIso) return []

  const holidaySet = new Set(term?.holidays ?? [])
  const datesConfigured = Boolean(term?.datesConfigured && term.startsOn && term.endsOn)
  const events: AcademicEvent[] = []
  const seenSharedKeys = new Set<string>()

  // Bound expansion to at most 45 days per calendar query for predictable performance
  let cur = startIso
  for (let i = 0; i < 45 && cur <= endIso; i++, cur = addDaysIso(cur, 1)) {
    if (term?.startsOn && cur < term.startsOn) continue
    if (term?.endsOn && cur > term.endsOn) break
    if (holidaySet.has(cur)) continue

    const acDay = getAcademicDayForIso(cur)
    if (!acDay) continue // Friday has no regular lectures

    for (const s of scheduled) {
      if (s.day !== acDay || !s.startTime || !s.endTime) continue

      const sharedKey = `${cur}|${s.startTime}|${s.endTime}|${s.room.toLowerCase()}|${(s.moduleCode || s.moduleName).toLowerCase()}`
      if (seenSharedKeys.has(sharedKey)) continue
      seenSharedKeys.add(sharedKey)

      const startMs = baghdadIsoToMs(cur, s.startTime)
      const endMs = baghdadIsoToMs(cur, s.endTime)
      const params = new URLSearchParams({
        department: s.departmentCode,
        level: s.level,
        major: s.major,
        day: acDay,
      })

      events.push({
        id: `lecture-${s.id}-${cur}`,
        sourceId: s.id,
        sourceType: 'lecture-session',
        category: 'lecture',
        title: s.moduleName,
        moduleCode: s.moduleCode && s.moduleCode !== 'TBA' ? s.moduleCode : undefined,
        dateIso: cur,
        startTime: s.startTime,
        endTime: s.endTime,
        startMs,
        endMs,
        durationCertainty: 'confirmed',
        location: s.room ? `Room ${s.room}` : 'Room TBA',
        status: deriveTimeStatus(startMs, endMs, cur, nowMs),
        href: `/schedules?${params.toString()}`,
        provisional: !datesConfigured,
        meta: {
          instructor: s.moduleLeader || 'TBA',
          departmentCode: s.departmentCode,
          departmentName: s.departmentName,
          level: s.level,
          major: s.major,
          credits: s.credits,
        },
      })
    }
  }

  return events
}

/**
 * Adapts the student's joined or organized study groups into unified academic events.
 * - Includes ONLY groups where `is_member || is_organizer`.
 * - Never fabricates an end time (`endTime: null`, `durationCertainty: 'unknown'`).
 * - Preserves Friday and holiday study groups (independent of regular teaching days).
 * - Excludes archived groups from active calendar views; preserves cancelled status clearly.
 */
export function adaptStudyGroupsToEvents(
  groups: readonly StudyGroup[],
  nowMs: number,
  options: { includeCancelled?: boolean } = {},
): AcademicEvent[] {
  const includeCancelled = options.includeCancelled ?? true
  const events: AcademicEvent[] = []

  for (const g of groups) {
    if (!g.is_member && !g.is_organizer) continue
    if (g.status === 'archived' || g.raw_status === 'ARCHIVED') continue
    const isCancelled = g.status === 'cancelled' || g.raw_status === 'CANCELLED'
    if (isCancelled && !includeCancelled) continue

    const startMs = Date.parse(g.meeting_at)
    if (Number.isNaN(startMs)) continue
    const parts = baghdadParts(startMs)
    const startTime = `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`

    events.push({
      id: `study-group-${g.id}`,
      sourceId: g.id,
      sourceType: 'study-group',
      category: 'study-group',
      title: g.title,
      moduleCode: g.topic || undefined,
      dateIso: parts.dateIso,
      startTime,
      endTime: null,
      startMs,
      endMs: null,
      durationCertainty: 'unknown',
      location: g.location,
      status: isCancelled ? 'cancelled' : deriveTimeStatus(startMs, null, parts.dateIso, nowMs),
      href: `/study-groups/${g.id}`,
      provisional: false,
      meta: {
        topic: g.topic,
        organizerName: g.organizer_name,
        memberCount: g.member_count,
        capacity: g.capacity,
        isOrganizer: g.is_organizer,
        isMember: g.is_member,
        clubName: g.club_name,
      },
    })
  }

  return events
}
