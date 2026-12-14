import { TIMEZONE } from '../time'
import { parseMinutes } from './conflicts'
import { ACADEMIC_DAYS, type AcademicDay, type FreeStudySlot, type LectureSession, type TermConfig } from './types'

export interface StudyCommitment {
  meetingAt: string
  durationMinutes?: number
}

export interface FreeSlotOptions {
  now?: Date
  maxSlots?: number
  minDurationMinutes?: number
  breakMinutes?: number
  campusStartMinutes?: number
  campusEndMinutes?: number
  term?: TermConfig | null
  existingCommitments?: readonly StudyCommitment[]
}

export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60)
  const m = total % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

const DAY_INDEX_JS: Record<AcademicDay, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Sat: 6,
}

export function getTodayAcademicDay(now: Date = new Date()): AcademicDay | null {
  const shortDay = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: TIMEZONE,
  }).format(now)
  return (ACADEMIC_DAYS as readonly string[]).includes(shortDay)
    ? (shortDay as AcademicDay)
    : null
}

export interface TeachingDayState {
  todayIso: string
  status: 'teaching' | 'friday' | 'holiday' | 'before-term' | 'after-term'
  todayAcademicDay: AcademicDay | null
  nextTeachingDay: AcademicDay | null
  nextTeachingIso: string | null
  nextTeachingLabel: string | null
}

function isoDateInBaghdad(ms: number): { iso: string; jsDay: number; utcDate: Date } {
  const b = new Date(ms + 3 * 60 * 60 * 1000)
  const y = b.getUTCFullYear()
  const m = b.getUTCMonth()
  const d = b.getUTCDate()
  return {
    iso: `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    jsDay: b.getUTCDay(),
    utcDate: new Date(Date.UTC(y, m, d)),
  }
}

const JS_DAY_TO_ACADEMIC: Partial<Record<number, AcademicDay>> = {
  6: 'Sat',
  0: 'Sun',
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
}

/**
 * Resolves today's teaching status and the next valid teaching day in Asia/Baghdad,
 * strictly respecting configured semester start/end dates and verified holiday dates.
 */
export function resolveTeachingDayState(
  nowMs: number,
  term?: TermConfig | null,
): TeachingDayState {
  const { iso: todayIso, jsDay, utcDate } = isoDateInBaghdad(nowMs)
  const holidaySet = new Set(term?.holidays ?? [])
  const todayAcademicDay = JS_DAY_TO_ACADEMIC[jsDay] ?? null

  let status: TeachingDayState['status'] = 'teaching'
  if (term?.endsOn && todayIso > term.endsOn) {
    status = 'after-term'
  } else if (term?.startsOn && todayIso < term.startsOn) {
    status = 'before-term'
  } else if (!todayAcademicDay) {
    status = 'friday'
  } else if (holidaySet.has(todayIso)) {
    status = 'holiday'
  }

  let nextTeachingDay: AcademicDay | null = null
  let nextTeachingIso: string | null = null
  let nextTeachingLabel: string | null = null

  if (status !== 'after-term') {
    for (let offset = 1; offset <= 120; offset++) {
      const candidate = new Date(utcDate.getTime() + offset * 86_400_000)
      const candIso = `${candidate.getUTCFullYear()}-${String(candidate.getUTCMonth() + 1).padStart(2, '0')}-${String(candidate.getUTCDate()).padStart(2, '0')}`
      if (term?.endsOn && candIso > term.endsOn) break
      if (term?.startsOn && candIso < term.startsOn) continue
      const acDay = JS_DAY_TO_ACADEMIC[candidate.getUTCDay()] ?? null
      if (!acDay || holidaySet.has(candIso)) continue
      nextTeachingDay = acDay
      nextTeachingIso = candIso
      nextTeachingLabel = new Intl.DateTimeFormat('en-GB', {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      }).format(candidate)
      break
    }
  }

  return {
    todayIso,
    status,
    todayAcademicDay: status === 'teaching' ? todayAcademicDay : null,
    nextTeachingDay,
    nextTeachingIso,
    nextTeachingLabel,
  }
}

/**
 * Returns the next upcoming Asia/Baghdad calendar date (`YYYY-MM-DD`) and friendly label
 * for the given academic day & start time, strictly in the future relative to `now` and
 * respecting optional semester start/end dates and holidays.
 */
export function nextBaghdadOccurrence(
  day: AcademicDay,
  startMinutes: number,
  now: Date = new Date(),
  term?: TermConfig | null,
): { isoDate: string; dateLabel: string; datetimeLocal: string; sortKey: number } | null {
  const baghdadMs = now.getTime() + 3 * 60 * 60 * 1000
  const baghdadNow = new Date(baghdadMs)
  const currentJsDay = baghdadNow.getUTCDay()
  const currentMinutes = baghdadNow.getUTCHours() * 60 + baghdadNow.getUTCMinutes()

  const targetJsDay = DAY_INDEX_JS[day]
  let deltaDays = (targetJsDay - currentJsDay + 7) % 7
  if (deltaDays === 0 && startMinutes <= currentMinutes + 15) {
    deltaDays = 7
  }

  const holidaySet = new Set(term?.holidays ?? [])

  for (let weekOffset = 0; weekOffset < 26; weekOffset++) {
    const targetDate = new Date(
      Date.UTC(
        baghdadNow.getUTCFullYear(),
        baghdadNow.getUTCMonth(),
        baghdadNow.getUTCDate() + deltaDays + weekOffset * 7,
      ),
    )
    const year = targetDate.getUTCFullYear()
    const month = String(targetDate.getUTCMonth() + 1).padStart(2, '0')
    const dom = String(targetDate.getUTCDate()).padStart(2, '0')
    const isoDate = `${year}-${month}-${dom}`

    if (term?.endsOn && isoDate > term.endsOn) {
      return null
    }
    if (term?.startsOn && isoDate < term.startsOn) {
      continue
    }
    if (holidaySet.has(isoDate)) {
      continue
    }

    const startStr = formatMinutes(startMinutes)
    const dateLabel = new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    }).format(targetDate)

    return {
      isoDate,
      dateLabel,
      datetimeLocal: `${isoDate}T${startStr}`,
      sortKey: targetDate.getTime() + startMinutes * 60 * 1000,
    }
  }

  return null
}

function parseBaghdadCommitment(c: StudyCommitment): { isoDate: string; start: number; end: number } | null {
  const ms = Date.parse(c.meetingAt)
  if (Number.isNaN(ms)) return null
  const baghdad = new Date(ms + 3 * 60 * 60 * 1000)
  const isoDate = `${baghdad.getUTCFullYear()}-${String(baghdad.getUTCMonth() + 1).padStart(2, '0')}-${String(baghdad.getUTCDate()).padStart(2, '0')}`
  const start = baghdad.getUTCHours() * 60 + baghdad.getUTCMinutes()
  const duration = c.durationMinutes ?? 60
  return { isoDate, start, end: start + duration }
}

/**
 * Analyzes a section's complete lecture schedule and finds timetable-based conflict-free study
 * slots during adaptive campus hours (automatically expanding for early morning or evening cohorts),
 * respecting optional semester boundaries, breaks, and existing study-group commitments.
 */
export function findFreeStudySlots(
  sessions: readonly LectureSession[],
  nowOrOptions: Date | FreeSlotOptions = new Date(),
  legacyMaxSlots?: number,
): FreeStudySlot[] {
  const opts: FreeSlotOptions =
    nowOrOptions instanceof Date
      ? { now: nowOrOptions, maxSlots: legacyMaxSlots ?? 6 }
      : nowOrOptions

  const now = opts.now ?? new Date()
  const maxSlots = opts.maxSlots ?? 6
  const minGap = opts.minDurationMinutes ?? 60
  const breakMin = opts.breakMinutes ?? 0
  const term = opts.term ?? null

  const commitments = (opts.existingCommitments ?? [])
    .map(parseBaghdadCommitment)
    .filter((x): x is NonNullable<typeof x> => x !== null)

  let earliestLecture = 9 * 60
  let latestLecture = 17 * 60 + 30

  const byDay = new Map<AcademicDay, Array<{ start: number; end: number; label: string }>>()
  for (const s of sessions) {
    if (s.byAppointment || !s.day) continue
    const start = parseMinutes(s.startTime)
    const end = parseMinutes(s.endTime)
    if (start === null || end === null || end <= start) continue
    if (start < earliestLecture) earliestLecture = start
    if (end > latestLecture) latestLecture = end
    const list = byDay.get(s.day) ?? []
    list.push({ start, end, label: s.moduleCode || s.moduleName })
    byDay.set(s.day, list)
  }

  // Adaptive campus bounds so early 08:30 undergrad and 16:30–19:30 evening PG cohorts both get useful slots
  const campusStart = opts.campusStartMinutes ?? Math.min(8 * 60 + 30, earliestLecture)
  const campusEnd = opts.campusEndMinutes ?? Math.max(17 * 60 + 30, Math.min(20 * 60 + 30, latestLecture + 60))

  const candidates: Array<FreeStudySlot & { sortKey: number }> = []

  const addCandidateIfFree = (
    day: AcademicDay,
    gapStart: number,
    gapEnd: number,
    context: string,
    priority: number,
  ) => {
    const startWithBreak = gapStart + breakMin
    const endWithBreak = gapEnd - breakMin
    const duration = endWithBreak - startWithBreak
    if (duration < minGap) return

    const occ = nextBaghdadOccurrence(day, startWithBreak, now, term)
    if (!occ) return

    // Skip slots overlapping any known existing study group commitment on that exact date
    const clashesWithGroup = commitments.some(
      (c) => c.isoDate === occ.isoDate && startWithBreak < c.end && c.start < endWithBreak,
    )
    if (clashesWithGroup) return

    candidates.push({
      id: `${day}-${startWithBreak}-${endWithBreak}`,
      day,
      dateLabel: occ.dateLabel,
      startTime: formatMinutes(startWithBreak),
      endTime: formatMinutes(endWithBreak),
      durationMinutes: duration,
      context,
      datetimeLocal: occ.datetimeLocal,
      priority,
      sortKey: occ.sortKey,
    })
  }

  for (const [day, rawIntervals] of byDay.entries()) {
    rawIntervals.sort((a, b) => a.start - b.start || a.end - b.end)
    const merged: Array<{ start: number; end: number; firstLabel: string; lastLabel: string }> = []
    for (const iv of rawIntervals) {
      const prev = merged[merged.length - 1]
      if (prev && iv.start <= prev.end) {
        if (iv.end > prev.end) {
          prev.end = iv.end
          prev.lastLabel = iv.label
        }
      } else {
        merged.push({ start: iv.start, end: iv.end, firstLabel: iv.label, lastLabel: iv.label })
      }
    }

    // 1. Gaps between lectures (highest priority)
    for (let i = 0; i < merged.length - 1; i++) {
      addCandidateIfFree(
        day,
        merged[i].end,
        merged[i + 1].start,
        `Free between ${merged[i].lastLabel} & ${merged[i + 1].firstLabel}`,
        1,
      )
    }

    // 2. Right after the last lecture (capped to 2h suggestion window)
    const last = merged[merged.length - 1]
    if (last && campusEnd - last.end >= minGap) {
      const gapEnd = Math.min(last.end + 120, campusEnd)
      addCandidateIfFree(day, last.end, gapEnd, `After ${last.lastLabel}`, 2)
    }

    // 3. Before the first lecture (when first class starts at least 90 min after campus start)
    const first = merged[0]
    if (first && first.start - campusStart >= 90) {
      const gapStart = Math.max(campusStart, first.start - 120)
      addCandidateIfFree(day, gapStart, first.start, `Before ${first.firstLabel}`, 3)
    }
  }

  candidates.sort((a, b) => a.priority - b.priority || a.sortKey - b.sortKey)
  return candidates.slice(0, maxSlots).map(({ sortKey: _s, ...slot }) => slot)
}

export function buildStudyGroupPrefillUrl(session: LectureSession): string {
  const params = new URLSearchParams()
  const topic = session.moduleCode
    ? `${session.moduleCode} ${session.moduleName}`.slice(0, 80)
    : session.moduleName.slice(0, 80)
  const title = session.moduleCode
    ? `${session.moduleCode} Study Session`.slice(0, 120)
    : `${session.moduleName} Study Session`.slice(0, 120)
  params.set('topic', topic)
  params.set('title', title)
  return `/study-groups/create?${params.toString()}`
}
