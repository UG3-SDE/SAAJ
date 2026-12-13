import { parseMinutes } from './conflicts'
import { nextBaghdadOccurrence } from './freeSlots'
import type { AcademicDay, LectureSession, TermConfig } from './types'

const ICS_BYDAY: Record<AcademicDay, string> = {
  Sat: 'SA',
  Sun: 'SU',
  Mon: 'MO',
  Tue: 'TU',
  Wed: 'WE',
  Thu: 'TH',
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
}

function toIcsDateTime(isoDate: string, hhmm: string): string {
  return `${isoDate.replace(/-/g, '')}T${hhmm.replace(':', '')}00`
}

/**
 * RFC 5545 Section 3.1 line folding: lines longer than 75 octets are folded with CRLF + single space.
 */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder()
  if (encoder.encode(line).length <= 75) return line

  const out: string[] = []
  let current = ''
  let currentBytes = 0
  const maxFirst = 75
  const maxContinuation = 74 // accounting for leading space octet

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length
    const limit = out.length === 0 ? maxFirst : maxContinuation
    if (currentBytes + chBytes > limit && current.length > 0) {
      out.push(out.length === 0 ? current : ` ${current}`)
      current = ch
      currentBytes = chBytes
    } else {
      current += ch
      currentBytes += chBytes
    }
  }
  if (current.length > 0) {
    out.push(out.length === 0 ? current : ` ${current}`)
  }
  return out.join('\r\n')
}

export interface IcsExportResult {
  ics: string
  eventCount: number
  semesterExpired: boolean
  datesConfigured: boolean
  /** True when official semester dates are unconfigured and only 1 provisional week was exported. */
  provisionalSingleWeek: boolean
}

/**
 * Generates an RFC 5545-compliant `.ics` calendar for scheduled lectures in Asia/Baghdad.
 * - When `term.startsOn` and `term.endsOn` are configured, emits recurring `RRULE` with `UNTIL=`
 *   bounded to `term.endsOn` and `EXDATE` for verified holidays.
 * - When official semester dates are NOT configured, avoids fabricating a 15-week authoritative
 *   recurrence and exports a single upcoming provisional week (non-recurring) with a clear notice.
 */
export function buildTimetableIcsDetailed(
  sessions: readonly LectureSession[],
  termOrLabel: TermConfig | string = 'AY26-27 Semester I (V-08)',
  now: Date = new Date(),
): IcsExportResult {
  const term: TermConfig | null =
    typeof termOrLabel === 'string' ? null : termOrLabel
  const termLabel = typeof termOrLabel === 'string' ? termOrLabel : termOrLabel.label
  const termCode = term?.code ?? termLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const datesConfigured = Boolean(term?.datesConfigured && term.startsOn && term.endsOn)

  const baghdadNow = new Date(now.getTime() + 3 * 60 * 60 * 1000)
  const todayIso = `${baghdadNow.getUTCFullYear()}-${String(baghdadNow.getUTCMonth() + 1).padStart(2, '0')}-${String(baghdadNow.getUTCDate()).padStart(2, '0')}`
  const semesterExpired = Boolean(term?.endsOn && todayIso > term.endsOn)

  const dtstamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
  const rawLines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//UKHConnect//Lecture Timetable//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(`UKH Timetable — ${termLabel}`)}`,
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

  let eventCount = 0

  if (!semesterExpired) {
    const untilUtc = datesConfigured && term?.endsOn ? `${term.endsOn.replace(/-/g, '')}T205959Z` : null
    for (const s of sessions) {
      if (s.byAppointment || !s.day || !s.startTime || !s.endTime) continue
      const startMin = parseMinutes(s.startTime)
      if (startMin === null) continue
      const occ = nextBaghdadOccurrence(s.day, startMin, now, term)
      if (!occ) continue

      eventCount++
      const summary =
        s.moduleCode && s.moduleCode !== 'TBA' ? `${s.moduleCode} · ${s.moduleName}` : s.moduleName
      const descParts = [
        `Instructor: ${s.moduleLeader || 'TBA'}`,
        `Section: ${s.departmentCode} ${s.level}${s.major ? ` (${s.major})` : ''}`,
        s.credits ? `Credits: ${s.credits}` : '',
        `Term: ${termLabel}`,
        ...(!datesConfigured
          ? ['Note: Provisional single-week export (official semester end date not yet configured).']
          : []),
      ].filter(Boolean)

      const recurrenceLines = untilUtc
        ? [
            `RRULE:FREQ=WEEKLY;BYDAY=${ICS_BYDAY[s.day]};UNTIL=${untilUtc}`,
            ...(term?.holidays?.length
              ? [
                  `EXDATE;TZID=Asia/Baghdad:${term.holidays
                    .map((d) => toIcsDateTime(d, s.startTime!))
                    .join(',')}`,
                ]
              : []),
          ]
        : []

      rawLines.push(
        'BEGIN:VEVENT',
        `UID:ukh-${termCode}-lecture-${s.id}@ukhconnect.local`,
        `DTSTAMP:${dtstamp}`,
        `DTSTART;TZID=Asia/Baghdad:${toIcsDateTime(occ.isoDate, s.startTime)}`,
        `DTEND;TZID=Asia/Baghdad:${toIcsDateTime(occ.isoDate, s.endTime)}`,
        ...recurrenceLines,
        `SUMMARY:${escapeIcsText(summary)}`,
        ...(s.room ? [`LOCATION:${escapeIcsText(`Room ${s.room}, UKH Campus`)}`] : []),
        `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`,
        'BEGIN:VALARM',
        'TRIGGER:-PT15M',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcsText(`${summary} starts in 15 minutes`)}`,
        'END:VALARM',
        'END:VEVENT',
      )
    }
  }

  rawLines.push('END:VCALENDAR')
  const folded = rawLines.map(foldIcsLine).join('\r\n') + '\r\n'
  return {
    ics: folded,
    eventCount,
    semesterExpired,
    datesConfigured,
    provisionalSingleWeek: !datesConfigured && eventCount > 0,
  }
}

export function buildTimetableIcs(
  sessions: readonly LectureSession[],
  termOrLabel: TermConfig | string = 'AY26-27 Semester I (V-08)',
  now: Date = new Date(),
): string {
  return buildTimetableIcsDetailed(sessions, termOrLabel, now).ics
}

export function downloadTimetableIcs(
  sessions: readonly LectureSession[],
  filename: string,
  termOrLabel?: TermConfig | string,
): IcsExportResult {
  const result = buildTimetableIcsDetailed(sessions, termOrLabel)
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
