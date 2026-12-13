import { describe, expect, it } from 'vitest'
import {
  adaptStudyGroupsToEvents,
  baghdadIsoToMs,
  baghdadParts,
  buildDailyTimelineGaps,
  buildUnifiedCalendarIcs,
  computeDailySummary,
  deduplicateAcademicEvents,
  detectAcademicConflicts,
  expandLecturesForRange,
  findCurrentAndNextActivity,
  formatCountdown,
  formatTimeOfDayGreeting,
  getWeekRangeSatToFri,
  sortAcademicEvents,
} from '../src/lib/academic-calendar'
import type { LectureSession, TermConfig } from '../src/lib/schedules'
import type { StudyGroup } from '../src/lib/studyGroups'

function makeLecture(overrides: Partial<LectureSession> = {}): LectureSession {
  return {
    id: '101',
    departmentCode: 'CSE',
    departmentName: 'Computer Science & Engineering',
    level: 'UG3',
    major: 'SE Sec1',
    day: 'Sat',
    startTime: '09:00',
    endTime: '10:30',
    byAppointment: false,
    moduleCode: 'CSE301',
    moduleName: 'Software Engineering',
    credits: '15',
    moduleLeader: 'Dr. Alan',
    room: 'F14',
    ...overrides,
  }
}

function makeGroup(overrides: Partial<StudyGroup> = {}): StudyGroup {
  return {
    id: '50',
    title: 'SE Exam Prep',
    topic: 'CSE301',
    description: 'Reviewing architecture patterns',
    meeting_at: '2026-12-12T13:00:00+03:00',
    location: 'Library Room 2',
    capacity: 6,
    status: 'scheduled',
    organizer_id: '1',
    organizer_name: 'Aland',
    club_id: null,
    club_name: null,
    member_count: 3,
    is_member: true,
    is_organizer: true,
    ...overrides,
  }
}

describe('academic-calendar dates (Asia/Baghdad)', () => {
  it('handles UTC to Asia/Baghdad (+03:00) date transitions accurately', () => {
    // 2026-12-12 22:30 UTC == 2026-12-13 01:30 Asia/Baghdad (Sunday)
    const ms = Date.parse('2026-12-12T22:30:00Z')
    const parts = baghdadParts(ms)
    expect(parts.dateIso).toBe('2026-12-13')
    expect(parts.hour).toBe(1)
    expect(parts.minute).toBe(30)
    expect(parts.academicDay).toBe('Sun')
  })

  it('computes Sat–Fri week ranges containing the given date', () => {
    // 2026-12-15 is Tuesday -> Sat 2026-12-12 through Fri 2026-12-18
    const range = getWeekRangeSatToFri('2026-12-15')
    expect(range.startIso).toBe('2026-12-12')
    expect(range.endIso).toBe('2026-12-18')
    expect(range.days).toHaveLength(7)
    expect(range.days[0]).toBe('2026-12-12')
    expect(range.days[6]).toBe('2026-12-18')
  })

  it('formats time-of-day greetings in Asia/Baghdad', () => {
    expect(formatTimeOfDayGreeting(baghdadIsoToMs('2026-12-12', '08:00'))).toBe('Good morning')
    expect(formatTimeOfDayGreeting(baghdadIsoToMs('2026-12-12', '14:00'))).toBe('Good afternoon')
    expect(formatTimeOfDayGreeting(baghdadIsoToMs('2026-12-12', '20:00'))).toBe('Good evening')
  })

  it('formats countdowns cleanly', () => {
    const base = baghdadIsoToMs('2026-12-12', '09:00')
    expect(formatCountdown(base, base)).toBe('starting now')
    expect(formatCountdown(base + 25 * 60_000, base)).toBe('in 25 min')
    expect(formatCountdown(base + 90 * 60_000, base)).toBe('in 1h 30m')
  })
})

describe('expandLecturesForRange', () => {
  it('respects configured semester boundaries and verified holidays', () => {
    const term: TermConfig = {
      code: 'AY26-27-S1',
      label: 'AY26–27 Semester I',
      academicYear: '2026-2027',
      semester: 'Semester I',
      version: 'V08',
      startsOn: '2026-12-12',
      endsOn: '2026-12-19',
      holidays: ['2026-12-12'],
      datesConfigured: true,
    }
    const lecture = makeLecture({ day: 'Sat' })
    const nowMs = baghdadIsoToMs('2026-12-12', '08:00')

    // Range covers Dec 5 (before term), Dec 12 (holiday), Dec 19 (valid), Dec 26 (after term)
    const events = expandLecturesForRange([lecture], '2026-12-05', '2026-12-26', term, nowMs)
    expect(events).toHaveLength(1)
    expect(events[0].dateIso).toBe('2026-12-19')
    expect(events[0].provisional).toBe(false)
  })

  it('marks lectures provisional when semester dates are unconfigured and excludes byAppointment', () => {
    const unconfiguredTerm: TermConfig = {
      code: 'AY26-27-S1',
      label: 'AY26–27 Semester I',
      academicYear: '2026-2027',
      semester: 'Semester I',
      version: 'V08',
      startsOn: null,
      endsOn: null,
      holidays: [],
      datesConfigured: false,
    }
    const scheduled = makeLecture({ id: '1', day: 'Sat' })
    const byAppt = makeLecture({ id: '2', byAppointment: true, day: null, startTime: null, endTime: null })
    const nowMs = baghdadIsoToMs('2026-12-12', '09:30')

    const events = expandLecturesForRange(
      [scheduled, byAppt],
      '2026-12-12',
      '2026-12-12',
      unconfiguredTerm,
      nowMs,
    )
    expect(events).toHaveLength(1)
    expect(events[0].provisional).toBe(true)
    expect(events[0].status).toBe('in-progress')
  })

  it('deduplicates shared lectures across sections on the same day and slot', () => {
    const sec1 = makeLecture({ id: '1', major: 'SE Sec1' })
    const sec2 = makeLecture({ id: '2', major: 'SE Sec2' })
    const nowMs = baghdadIsoToMs('2026-12-12', '08:00')
    const events = expandLecturesForRange([sec1, sec2], '2026-12-12', '2026-12-12', null, nowMs)
    expect(events).toHaveLength(1)
  })
})

describe('adaptStudyGroupsToEvents', () => {
  it('includes only joined/organized groups, preserves Friday groups, and never fabricates endTime', () => {
    const nowMs = baghdadIsoToMs('2026-12-11', '09:00') // Friday
    const fridayJoined = makeGroup({
      id: '10',
      title: 'Friday Algorithms',
      meeting_at: '2026-12-11T15:00:00+03:00',
      is_member: true,
      is_organizer: false,
    })
    const unrelated = makeGroup({
      id: '11',
      title: 'Someone Elses Group',
      meeting_at: '2026-12-11T16:00:00+03:00',
      is_member: false,
      is_organizer: false,
    })
    const cancelled = makeGroup({
      id: '12',
      title: 'Cancelled Review',
      meeting_at: '2026-12-11T17:00:00+03:00',
      status: 'cancelled',
      is_member: true,
      is_organizer: false,
    })

    const events = adaptStudyGroupsToEvents([fridayJoined, unrelated, cancelled], nowMs)
    expect(events.map((e) => e.sourceId)).toEqual(['10', '12'])
    expect(events[0].dateIso).toBe('2026-12-11')
    expect(events[0].endTime).toBeNull()
    expect(events[0].endMs).toBeNull()
    expect(events[0].durationCertainty).toBe('unknown')
    expect(events[0].status).toBe('upcoming')
    expect(events[1].status).toBe('cancelled')

    // 2 hours after start on the same day -> still 'in-progress' (never fabricated as verified completed)
    const twoHoursLaterSameDay = baghdadIsoToMs('2026-12-11', '17:00')
    const sameDayEvents = adaptStudyGroupsToEvents([fridayJoined], twoHoursLaterSameDay)
    expect(sameDayEvents[0].status).toBe('in-progress')

    // Next calendar day -> 'completed'
    const nextDay = baghdadIsoToMs('2026-12-12', '08:00')
    const nextDayEvents = adaptStudyGroupsToEvents([fridayJoined], nextDay)
    expect(nextDayEvents[0].status).toBe('completed')
  })
})

describe('detectAcademicConflicts, timeline gaps, summary, and current/next', () => {
  it('distinguishes confirmed vs possible overlaps and ignores adjacent non-overlapping lectures', () => {
    const nowMs = baghdadIsoToMs('2026-12-12', '08:00')
    const l1 = makeLecture({ id: '1', startTime: '09:00', endTime: '10:30', moduleCode: 'CSE301' })
    const l2Adjacent = makeLecture({
      id: '2',
      startTime: '10:30',
      endTime: '12:00',
      moduleCode: 'CSE302',
      moduleName: 'Computer Networks',
    })
    const l3Overlap = makeLecture({
      id: '3',
      startTime: '10:00',
      endTime: '11:30',
      moduleCode: 'CSE303',
      moduleName: 'Operating Systems',
    })
    const groupDuring = makeGroup({
      id: '50',
      meeting_at: '2026-12-12T11:45:00+03:00', // starts inside l2Adjacent (10:30–12:00) -> confirmed
    })
    const groupBefore = makeGroup({
      id: '51',
      meeting_at: '2026-12-12T08:30:00+03:00', // unknown duration starting 30 min before l1 (09:00) -> possible
    })

    const lectures = expandLecturesForRange(
      [l1, l2Adjacent, l3Overlap],
      '2026-12-12',
      '2026-12-12',
      null,
      nowMs,
    )
    const groups = adaptStudyGroupsToEvents([groupDuring, groupBefore], nowMs)
    const all = sortAcademicEvents(deduplicateAcademicEvents([...lectures, ...groups]))

    const conflicts = detectAcademicConflicts(all)
    expect(conflicts.get(lectures[0].id)?.kind).toBe('confirmed')
    expect(conflicts.get(lectures[2].id)?.kind).toBe('confirmed')
    expect(conflicts.get(groups[0].id)?.kind).toBe('confirmed')
    expect(conflicts.get(groups[1].id)?.kind).toBe('possible')

    // Adjacent lectures alone produce zero conflicts
    const adjacentOnly = detectAcademicConflicts([lectures[0], lectures[1]])
    expect(adjacentOnly.size).toBe(0)
  })

  it('computes gaps, daily summary, and current/next activities accurately', () => {
    const nowMs = baghdadIsoToMs('2026-12-12', '09:30')
    const l1 = makeLecture({ id: '1', startTime: '09:00', endTime: '10:30', moduleCode: 'CSE301' })
    const l2 = makeLecture({
      id: '2',
      startTime: '12:00',
      endTime: '13:30',
      moduleCode: 'CSE302',
      moduleName: 'Computer Networks',
    })
    const g1 = makeGroup({ id: '50', meeting_at: '2026-12-12T14:30:00+03:00' })

    const events = sortAcademicEvents([
      ...expandLecturesForRange([l1, l2], '2026-12-12', '2026-12-12', null, nowMs),
      ...adaptStudyGroupsToEvents([g1], nowMs),
    ])

    const gaps = buildDailyTimelineGaps(events)
    expect(gaps).toHaveLength(2)
    expect(gaps[0].durationMinutes).toBe(90)
    expect(gaps[1].durationMinutes).toBe(60)

    const summary = computeDailySummary(events, gaps, nowMs)
    expect(summary.lectureCount).toBe(2)
    expect(summary.studyGroupCount).toBe(1)
    expect(summary.remainingCount).toBe(3)
    expect(summary.estimatedFreeMinutes).toBe(150)
    expect(summary.hasUnknownDurations).toBe(true)

    const { current, nextToday } = findCurrentAndNextActivity(events, '2026-12-12', nowMs)
    expect(current.map((e) => e.moduleCode)).toEqual(['CSE301'])
    expect(nextToday?.moduleCode).toBe('CSE302')
  })
})

describe('buildUnifiedCalendarIcs', () => {
  it('exports lectures with DTEND and study groups without fabricating DTEND', () => {
    const nowMs = baghdadIsoToMs('2026-12-12', '08:00')
    const lecture = expandLecturesForRange(
      [makeLecture()],
      '2026-12-12',
      '2026-12-12',
      null,
      nowMs,
    )
    const group = adaptStudyGroupsToEvents(
      [
        makeGroup({ id: '50', title: 'Networks Prep', meeting_at: '2026-12-12T13:00:00+03:00' }),
        makeGroup({ id: '51', title: 'Cancelled Group', status: 'cancelled' }),
      ],
      nowMs,
    )

    const result = buildUnifiedCalendarIcs([...lecture, ...group], {
      calendarName: 'UKH Personal Calendar',
    })
    expect(result.eventCount).toBe(2)
    expect(result.ics).toContain('BEGIN:VCALENDAR')
    expect(result.ics).toContain('SUMMARY:CSE301 · Software Engineering')
    expect(result.ics).toContain('DTEND;TZID=Asia/Baghdad:20261212T103000')
    expect(result.ics).toContain('SUMMARY:CSE301 · Networks Prep')
    expect(result.ics).not.toContain('Cancelled Group')

    // Verify study group VEVENT block does NOT contain DTEND
    const blocks = result.ics.split('BEGIN:VEVENT')
    const groupBlock = blocks.find((b) => b.includes('Networks Prep'))
    expect(groupBlock).toBeDefined()
    expect(groupBlock).toContain('DTSTART;TZID=Asia/Baghdad:20261212T130000')
    expect(groupBlock).not.toContain('DTEND')
  })
})
