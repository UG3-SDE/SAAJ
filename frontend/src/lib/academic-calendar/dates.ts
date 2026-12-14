import type { AcademicDay } from '../schedules/types'

const BAGHDAD_OFFSET_MS = 3 * 60 * 60 * 1000

const JS_DAY_TO_ACADEMIC: Partial<Record<number, AcademicDay>> = {
  6: 'Sat',
  0: 'Sun',
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
}

export interface BaghdadDateParts {
  dateIso: string
  year: number
  month: number
  day: number
  hour: number
  minute: number
  minutesOfDay: number
  jsDay: number
  academicDay: AcademicDay | null
}

/** Extracts calendar & wall-clock components in Asia/Baghdad (UTC+03:00, no DST). */
export function baghdadParts(ms: number): BaghdadDateParts {
  const b = new Date(ms + BAGHDAD_OFFSET_MS)
  const year = b.getUTCFullYear()
  const month = b.getUTCMonth() + 1
  const day = b.getUTCDate()
  const hour = b.getUTCHours()
  const minute = b.getUTCMinutes()
  const jsDay = b.getUTCDay()
  return {
    dateIso: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    year,
    month,
    day,
    hour,
    minute,
    minutesOfDay: hour * 60 + minute,
    jsDay,
    academicDay: JS_DAY_TO_ACADEMIC[jsDay] ?? null,
  }
}

export function baghdadIsoToMs(dateIso: string, hhmm: string): number {
  return Date.parse(`${dateIso}T${hhmm}:00+03:00`)
}

export function parseIsoDateUtc(dateIso: string): Date {
  const [y, m, d] = dateIso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export function formatUtcDateIso(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

export function addDaysIso(dateIso: string, deltaDays: number): string {
  const d = parseIsoDateUtc(dateIso)
  d.setUTCDate(d.getUTCDate() + deltaDays)
  return formatUtcDateIso(d)
}

export function getAcademicDayForIso(dateIso: string): AcademicDay | null {
  const jsDay = parseIsoDateUtc(dateIso).getUTCDay()
  return JS_DAY_TO_ACADEMIC[jsDay] ?? null
}

/** Returns the 7-day UKH week (Saturday through Friday) containing `anchorDateIso`. */
export function getWeekRangeSatToFri(anchorDateIso: string): {
  startIso: string
  endIso: string
  days: string[]
} {
  const jsDay = parseIsoDateUtc(anchorDateIso).getUTCDay()
  // Saturday = 6 -> offset 0; Sunday = 0 -> offset 1; ... Friday = 5 -> offset 6
  const offsetFromSat = (jsDay + 1) % 7
  const startIso = addDaysIso(anchorDateIso, -offsetFromSat)
  const days = Array.from({ length: 7 }, (_, i) => addDaysIso(startIso, i))
  return { startIso, endIso: days[6], days }
}

/** Returns a Saturday-aligned calendar month grid covering the month of `anchorDateIso`. */
export function getMonthGridDays(anchorDateIso: string): {
  startIso: string
  endIso: string
  days: string[]
  monthIndex: number
  year: number
  monthLabel: string
} {
  const anchor = parseIsoDateUtc(anchorDateIso)
  const year = anchor.getUTCFullYear()
  const monthIndex = anchor.getUTCMonth()
  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1))
  const lastOfMonth = new Date(Date.UTC(year, monthIndex + 1, 0))

  const startOffset = (firstOfMonth.getUTCDay() + 1) % 7
  const endOffset = 6 - ((lastOfMonth.getUTCDay() + 1) % 7)

  const gridStart = new Date(firstOfMonth.getTime() - startOffset * 86_400_000)
  const gridEnd = new Date(lastOfMonth.getTime() + endOffset * 86_400_000)

  const days: string[] = []
  for (let cur = new Date(gridStart); cur <= gridEnd; cur.setUTCDate(cur.getUTCDate() + 1)) {
    days.push(formatUtcDateIso(cur))
  }

  const monthLabel = new Intl.DateTimeFormat('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(firstOfMonth)

  return {
    startIso: days[0],
    endIso: days[days.length - 1],
    days,
    monthIndex,
    year,
    monthLabel,
  }
}

export function formatTimeOfDayGreeting(ms: number): string {
  const { hour } = baghdadParts(ms)
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function formatBaghdadLongDate(dateIso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parseIsoDateUtc(dateIso))
}

export function formatShortDayHeader(dateIso: string): { weekdayShort: string; dayNum: string } {
  const d = parseIsoDateUtc(dateIso)
  return {
    weekdayShort: new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' }).format(d),
    dayNum: String(d.getUTCDate()),
  }
}

export function formatCountdown(targetMs: number, nowMs: number): string {
  const diffMin = Math.round((targetMs - nowMs) / 60_000)
  if (diffMin <= 1) return 'starting now'
  if (diffMin < 60) return `in ${diffMin} min`
  const hours = Math.floor(diffMin / 60)
  const mins = diffMin % 60
  if (hours < 24) {
    return mins === 0 ? `in ${hours}h` : `in ${hours}h ${mins}m`
  }
  const days = Math.floor(hours / 24)
  return days === 1 ? 'tomorrow' : `in ${days} days`
}
