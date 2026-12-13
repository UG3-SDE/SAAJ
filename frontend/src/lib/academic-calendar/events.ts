import { formatMinutes, parseMinutes } from '../schedules'
import type { AcademicEvent, DailySummary, TimelineGap } from './types'

export function sortAcademicEvents(events: readonly AcademicEvent[]): AcademicEvent[] {
  return [...events].sort(
    (a, b) =>
      a.startMs - b.startMs ||
      a.category.localeCompare(b.category) ||
      a.title.localeCompare(b.title) ||
      a.id.localeCompare(b.id),
  )
}

export function deduplicateAcademicEvents(events: readonly AcademicEvent[]): AcademicEvent[] {
  const seen = new Set<string>()
  const out: AcademicEvent[] = []
  for (const e of events) {
    if (!seen.has(e.id)) {
      seen.add(e.id)
      out.push(e)
    }
  }
  return out
}

export function filterEventsForDate(
  events: readonly AcademicEvent[],
  dateIso: string,
): AcademicEvent[] {
  return sortAcademicEvents(events.filter((e) => e.dateIso === dateIso))
}

/**
 * Identifies meaningful free gaps (>= `minGapMinutes`) between active commitments on a single day.
 * When a preceding study group has an unknown duration, assumes a conservative 60-minute buffer
 * and flags `hasUnknownDurationNeighbor: true` so the UI never falsely guarantees free time.
 */
export function buildDailyTimelineGaps(
  dayEvents: readonly AcademicEvent[],
  minGapMinutes = 45,
): TimelineGap[] {
  const active = sortAcademicEvents(
    dayEvents.filter((e) => e.status !== 'cancelled' && e.status !== 'archived'),
  )
  if (active.length < 2) return []

  const gaps: TimelineGap[] = []
  let prevEndMin: number | null = null
  let prevTitle = ''
  let prevUnknown = false

  for (const e of active) {
    const startMin = parseMinutes(e.startTime)
    if (startMin === null) continue
    const endMin = e.endTime ? parseMinutes(e.endTime) : startMin + 60
    const isUnknown = e.durationCertainty === 'unknown'

    if (prevEndMin !== null && startMin - prevEndMin >= minGapMinutes) {
      const startStr = formatMinutes(prevEndMin)
      const endStr = formatMinutes(startMin)
      gaps.push({
        id: `gap-${e.dateIso}-${prevEndMin}-${startMin}`,
        dateIso: e.dateIso,
        startTime: startStr,
        endTime: endStr,
        durationMinutes: startMin - prevEndMin,
        beforeTitle: prevTitle,
        afterTitle: e.title,
        datetimeLocal: `${e.dateIso}T${startStr}`,
        hasUnknownDurationNeighbor: prevUnknown,
      })
    }

    if (endMin !== null && (prevEndMin === null || endMin > prevEndMin)) {
      prevEndMin = endMin
      prevTitle = e.title
      prevUnknown = isUnknown
    }
  }

  return gaps
}

export function computeDailySummary(
  dayEvents: readonly AcademicEvent[],
  gaps: readonly TimelineGap[],
  nowMs: number,
): DailySummary {
  const active = dayEvents.filter((e) => e.status !== 'cancelled' && e.status !== 'archived')
  const lectureCount = active.filter((e) => e.category === 'lecture').length
  const studyGroupCount = active.filter((e) => e.category === 'study-group').length
  const remainingCount = active.filter(
    (e) => e.status === 'upcoming' || (e.status === 'in-progress' && (e.endMs === null || e.endMs > nowMs)),
  ).length
  const estimatedFreeMinutes = gaps.reduce((sum, g) => sum + g.durationMinutes, 0)
  const hasUnknownDurations = active.some((e) => e.durationCertainty === 'unknown')

  return {
    lectureCount,
    studyGroupCount,
    remainingCount,
    estimatedFreeMinutes,
    hasUnknownDurations,
  }
}

export function findCurrentAndNextActivity(
  events: readonly AcademicEvent[],
  todayIso: string,
  nowMs: number,
): {
  current: AcademicEvent[]
  nextToday: AcademicEvent | null
  nextLaterDay: AcademicEvent | null
} {
  const active = sortAcademicEvents(
    events.filter((e) => e.status !== 'cancelled' && e.status !== 'archived'),
  )
  const current = active.filter((e) => e.dateIso === todayIso && e.status === 'in-progress')
  const nextToday =
    active.find((e) => e.dateIso === todayIso && e.status === 'upcoming' && e.startMs > nowMs) ??
    null
  const nextLaterDay =
    active.find((e) => e.dateIso > todayIso && e.startMs > nowMs) ?? null

  return { current, nextToday, nextLaterDay }
}
