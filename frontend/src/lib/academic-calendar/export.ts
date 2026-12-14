import { foldIcsLine } from '../schedules/ics'
import type { AcademicEvent, AcademicEventCategory } from './types'

function escapeIcs(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
}

function toIcsDt(dateIso: string, hhmm: string): string {
  return `${dateIso.replace(/-/g, '')}T${hhmm.replace(':', '')}00`
}

export interface UnifiedIcsResult {
  ics: string
  eventCount: number
  includesProvisional: boolean
}

/**
 * Generates an RFC 5545 `.ics` file for unified academic events (lectures + joined/organized study groups)
 * within the selected range and categories. Never fabricates `DTEND` for study groups with unknown duration.
 */
export function buildUnifiedCalendarIcs(
  events: readonly AcademicEvent[],
  options: {
    calendarName?: string
    categories?: readonly AcademicEventCategory[]
    now?: Date
  } = {},
): UnifiedIcsResult {
  const now = options.now ?? new Date()
  const calName = options.calendarName ?? 'UKHConnect Academic Calendar'
  const catSet = options.categories ? new Set(options.categories) : null

  const eligible = events.filter((e) => {
    if (e.status === 'cancelled' || e.status === 'archived') return false
    if (catSet && !catSet.has(e.category)) return false
    return true
  })

  const dtstamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//UKHConnect//Academic Calendar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcs(calName)}`,
    'X-WR-TIMEZONE:Asia/Baghdad',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Baghdad',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0300',
    'TZOFFSETTO:+0300',
    'TZNAME:AST',
    'END:STANDARD',
    'END:VTIMEZONE',
  ]

  let includesProvisional = false

  for (const e of eligible) {
    if (e.provisional) includesProvisional = true
    const summary = e.moduleCode ? `${e.moduleCode} · ${e.title}` : e.title
    const descParts = [
      `Category: ${e.category === 'lecture' ? 'Lecture' : 'Study Group'}`,
      e.meta.instructor ? `Instructor: ${e.meta.instructor}` : '',
      e.meta.organizerName ? `Organizer: ${e.meta.organizerName}` : '',
      e.durationCertainty === 'unknown' ? 'Duration: Not specified (start time only)' : '',
      e.provisional ? 'Note: Provisional lecture date (official semester boundaries not yet configured)' : '',
    ].filter(Boolean)

    lines.push(
      'BEGIN:VEVENT',
      `UID:ukh-cal-${e.id}@ukhconnect.local`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;TZID=Asia/Baghdad:${toIcsDt(e.dateIso, e.startTime)}`,
      ...(e.endTime ? [`DTEND;TZID=Asia/Baghdad:${toIcsDt(e.dateIso, e.endTime)}`] : []),
      `SUMMARY:${escapeIcs(summary)}`,
      ...(e.location ? [`LOCATION:${escapeIcs(e.location)}`] : []),
      `DESCRIPTION:${escapeIcs(descParts.join('\n'))}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT15M',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcs(`${summary} starts in 15 minutes`)}`,
      'END:VALARM',
      'END:VEVENT',
    )
  }

  lines.push('END:VCALENDAR')
  return {
    ics: lines.map(foldIcsLine).join('\r\n') + '\r\n',
    eventCount: eligible.length,
    includesProvisional,
  }
}

export function downloadUnifiedCalendarIcs(
  events: readonly AcademicEvent[],
  filename: string,
  options?: { calendarName?: string; categories?: readonly AcademicEventCategory[] },
): UnifiedIcsResult {
  const result = buildUnifiedCalendarIcs(events, options)
  if (result.eventCount === 0) return result
  const blob = new Blob([result.ics], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.ics') ? filename : `${filename}.ics`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
  return result
}
