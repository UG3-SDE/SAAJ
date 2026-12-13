import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import Schedules from '../src/pages/Schedules'
import TodaysLecturesCard from '../src/components/schedules/TodaysLecturesCard'
import {
  buildTimetableIcsDetailed,
  detectScheduleConflicts,
  findAmbiguousMultiSectionModules,
  findFreeStudySlots,
  foldIcsLine,
  loadSavedCohort,
  removePinnedModule,
  replacePinnedSectionForModule,
  resolveTeachingDayState,
  saveCohort,
  type LectureSession,
  type ScheduleMeta,
  type TermConfig,
} from '../src/lib/schedules'

const mocks = vi.hoisted(() => ({
  fetchScheduleMeta: vi.fn(),
  fetchSchedules: vi.fn(),
  fetchAllSchedules: vi.fn(),
  fetchTimetablePreferences: vi.fn(),
  saveTimetablePreferences: vi.fn(),
  clearTimetablePreferences: vi.fn(),
  listStudyGroups: vi.fn(),
  createStudyGroup: vi.fn(),
  user: { id: '101', displayName: 'Sara Ali' },
}))

vi.mock('../src/lib/auth', () => ({
  useAuth: () => ({ user: mocks.user, isLeader: false, isAdmin: false }),
}))

vi.mock('../src/lib/schedules', async (original) => ({
  ...(await original<typeof import('../src/lib/schedules')>()),
  fetchScheduleMeta: mocks.fetchScheduleMeta,
  fetchSchedules: mocks.fetchSchedules,
  fetchAllSchedules: mocks.fetchAllSchedules,
  fetchTimetablePreferences: mocks.fetchTimetablePreferences,
  saveTimetablePreferences: mocks.saveTimetablePreferences,
  clearTimetablePreferences: mocks.clearTimetablePreferences,
}))

vi.mock('../src/lib/studyGroups', async (original) => ({
  ...(await original<typeof import('../src/lib/studyGroups')>()),
  listStudyGroups: mocks.listStudyGroups,
  createStudyGroup: mocks.createStudyGroup,
}))

const sampleTerm: TermConfig = {
  code: 'AY26-27-S1-V08',
  label: 'AY26-27 Semester I (V-08)',
  academicYear: '2026-2027',
  semester: 'Semester I',
  version: 'V-08',
  startsOn: null,
  endsOn: null,
  holidays: [],
  datesConfigured: false,
}

const sampleMeta: ScheduleMeta = {
  termLabel: 'AY26-27 Semester I (V-08)',
  term: sampleTerm,
  days: ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'],
  totalSessions: 868,
  departments: [
    {
      code: 'CSE',
      name: 'Computer Science and Engineering',
      levels: [
        { level: 'UGII', majors: ['SE', 'CS'] },
        { level: 'UGIII', majors: ['SE', 'CS'] },
      ],
    },
    {
      code: 'LAW',
      name: 'Law',
      levels: [{ level: 'UGI', majors: ['LAW'] }],
    },
  ],
}

const sampleSessions: LectureSession[] = [
  {
    id: '1',
    departmentCode: 'CSE',
    departmentName: 'Computer Science and Engineering',
    level: 'UGIII',
    major: 'SE',
    moduleCode: 'CSE301',
    moduleName: 'Software Engineering',
    credits: '3',
    day: 'Sun',
    startTime: '09:00',
    endTime: '10:30',
    room: 'F14',
    moduleLeader: 'Dr. Alan',
    byAppointment: false,
  },
  {
    id: '2',
    departmentCode: 'CSE',
    departmentName: 'Computer Science and Engineering',
    level: 'UGIII',
    major: 'SE',
    moduleCode: 'CSE305',
    moduleName: 'Database Systems',
    credits: '3',
    day: 'Sun',
    startTime: '10:00',
    endTime: '11:30',
    room: 'F16',
    moduleLeader: 'Dr. Sara',
    byAppointment: false,
  },
  {
    id: '3',
    departmentCode: 'CSE',
    departmentName: 'Computer Science and Engineering',
    level: 'PGII',
    major: 'CSE',
    moduleCode: 'CSE699',
    moduleName: 'Master Thesis',
    credits: '6',
    day: null,
    startTime: null,
    endTime: null,
    room: 'TBA',
    moduleLeader: 'Supervisor',
    byAppointment: true,
  },
]

beforeEach(() => {
  window.localStorage.clear()
  mocks.fetchScheduleMeta.mockReset()
  mocks.fetchSchedules.mockReset()
  mocks.fetchAllSchedules.mockReset()
  mocks.fetchTimetablePreferences.mockReset()
  mocks.saveTimetablePreferences.mockReset()
  mocks.clearTimetablePreferences.mockReset()
  mocks.listStudyGroups.mockReset()
  mocks.createStudyGroup.mockReset()

  mocks.fetchScheduleMeta.mockResolvedValue(sampleMeta)
  mocks.fetchSchedules.mockResolvedValue({ items: sampleSessions, hasMore: false })
  mocks.fetchAllSchedules.mockResolvedValue({ items: sampleSessions, truncated: false })
  mocks.fetchTimetablePreferences.mockResolvedValue({
    department: '',
    level: '',
    major: '',
    pinnedSessionIds: [],
    outdated: false,
  })
  mocks.saveTimetablePreferences.mockImplementation(async (input) => ({
    department: input.department,
    level: input.level,
    major: input.major,
    pinnedSessionIds: input.pinnedSessionIds ?? [],
    outdated: false,
  }))
  mocks.clearTimetablePreferences.mockResolvedValue(undefined)
  mocks.listStudyGroups.mockResolvedValue([])
  mocks.createStudyGroup.mockResolvedValue('42')
})

describe('schedule helpers (conflicts, free slots, ICS, pins, term boundaries)', () => {
  it('flags genuine overlaps, ignores adjacent non-overlapping slots and shared identical lectures', () => {
    const sharedCrossListed: LectureSession = { ...sampleSessions[0], id: '99', major: 'CS' }
    const adjacent: LectureSession = {
      ...sampleSessions[0],
      id: '4',
      moduleCode: 'CSE309',
      moduleName: 'Compilers',
      startTime: '11:30',
      endTime: '13:00',
      room: 'F18',
    }
    const conflicts = detectScheduleConflicts([
      sampleSessions[0],
      sharedCrossListed,
      sampleSessions[1],
      adjacent,
      sampleSessions[2],
    ])
    expect(conflicts.has('1')).toBe(true)
    expect(conflicts.has('2')).toBe(true)
    expect(conflicts.has('4')).toBe(false)
    expect(conflicts.has('3')).toBe(false)
    expect(detectScheduleConflicts([sampleSessions[0], sharedCrossListed]).size).toBe(0)
  })

  it('replaces incompatible pinned section IDs for the same course while preserving other courses', () => {
    const known: LectureSession[] = [
      { ...sampleSessions[0], id: '10', moduleCode: 'CSE301', major: 'SE' },
      { ...sampleSessions[0], id: '11', moduleCode: 'CSE301', major: 'CS' },
      { ...sampleSessions[1], id: '20', moduleCode: 'CSE305', major: 'SE' },
    ]
    const replaced = replacePinnedSectionForModule(['10', '20'], 'CSE301', ['11'], known)
    expect(replaced).toEqual(['20', '11'])

    const removed = removePinnedModule(replaced, 'CSE301', known)
    expect(removed).toEqual(['20'])
  })

  it('isolates saved cohort preferences per account and purges legacy shared key', () => {
    window.localStorage.setItem('ukh.timetable.cohort', JSON.stringify({ department: 'LAW' }))
    saveCohort({ department: 'CSE', level: 'UGIII', major: 'SE' }, '101')
    expect(window.localStorage.getItem('ukh.timetable.cohort')).toBeNull()
    expect(loadSavedCohort('101')).toEqual({ department: 'CSE', level: 'UGIII', major: 'SE' })
    expect(loadSavedCohort('202')).toBeNull()
  })

  it('calculates free slots for evening PG schedules and skips existing study-group commitments', () => {
    const eveningPg: LectureSession[] = [
      {
        ...sampleSessions[0],
        id: '50',
        level: 'PGI',
        day: 'Mon',
        startTime: '16:30',
        endTime: '19:30',
        moduleCode: 'ARC603',
      },
    ]
    const fixedNow = new Date('2026-12-11T10:00:00+03:00')
    const slots = findFreeStudySlots(eveningPg, {
      now: fixedNow,
      existingCommitments: [{ meetingAt: '2026-12-14T14:30:00+03:00', durationMinutes: 90 }],
    })
    expect(slots.some((s) => s.startTime === '19:30')).toBe(true)
    expect(slots.some((s) => s.startTime === '14:30')).toBe(false)
  })

  it('exports provisional single-week non-recurring ICS when semester dates are unconfigured, and bounded UNTIL when configured', () => {
    const fixedNow = new Date('2026-12-11T10:00:00+03:00')

    // Unconfigured dates -> NO authoritative RRULE
    const provisional = buildTimetableIcsDetailed(sampleSessions, sampleTerm, fixedNow)
    expect(provisional.provisionalSingleWeek).toBe(true)
    expect(provisional.datesConfigured).toBe(false)
    expect(provisional.eventCount).toBe(2)
    expect(provisional.ics).not.toContain('RRULE:')
    expect(provisional.ics).toContain('Provisional single-week export')

    // Configured dates -> UNTIL + EXDATE
    const boundedTerm: TermConfig = {
      ...sampleTerm,
      startsOn: '2026-09-20',
      endsOn: '2027-01-15',
      holidays: ['2026-12-20'],
      datesConfigured: true,
    }
    const bounded = buildTimetableIcsDetailed(sampleSessions, boundedTerm, fixedNow)
    expect(bounded.provisionalSingleWeek).toBe(false)
    expect(bounded.datesConfigured).toBe(true)
    expect(bounded.ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=SU;UNTIL=20270115T205959Z')
    expect(bounded.ics).toContain('EXDATE;TZID=Asia/Baghdad:20261220T090000')
    expect(bounded.ics).not.toContain('Master Thesis')

    // Expired semester -> 0 events
    const expired = buildTimetableIcsDetailed(
      sampleSessions,
      boundedTerm,
      new Date('2027-02-01T10:00:00+03:00'),
    )
    expect(expired.semesterExpired).toBe(true)
    expect(expired.eventCount).toBe(0)

    expect(foldIcsLine('DESCRIPTION:' + 'A'.repeat(100))).toContain('\r\n ')
  })

  it('resolves teaching day state respecting semester boundaries and verified holidays', () => {
    const term: TermConfig = {
      ...sampleTerm,
      startsOn: '2026-09-20',
      endsOn: '2026-12-20',
      holidays: ['2026-12-13', '2026-12-14'],
      datesConfigured: true,
    }
    // 2026-12-13 is a Sunday holiday, 14th is also holiday -> next teaching day is Tue 15 Dec
    const holidayState = resolveTeachingDayState(Date.parse('2026-12-13T09:00:00+03:00'), term)
    expect(holidayState.status).toBe('holiday')
    expect(holidayState.nextTeachingDay).toBe('Tue')
    expect(holidayState.nextTeachingIso).toBe('2026-12-15')

    const afterState = resolveTeachingDayState(Date.parse('2026-12-21T09:00:00+03:00'), term)
    expect(afterState.status).toBe('after-term')
    expect(afterState.nextTeachingDay).toBeNull()

    expect(findAmbiguousMultiSectionModules([sampleSessions[0], { ...sampleSessions[0], id: '99', major: 'CS' }])).toHaveLength(1)
  })
})

describe('Schedules page pagination race & PlanStudyGroupModal error/truncation handling', () => {
  it('ignores stale Load More responses after the user switches departments', async () => {
    let resolveLoadMore!: (val: { items: LectureSession[]; hasMore: boolean }) => void
    const pendingLoadMore = new Promise<{ items: LectureSession[]; hasMore: boolean }>((r) => {
      resolveLoadMore = r
    })

    const lawSession: LectureSession = {
      ...sampleSessions[0],
      id: '300',
      departmentCode: 'LAW',
      departmentName: 'Law',
      level: 'UGI',
      major: 'LAW',
      moduleCode: 'LAW101',
      moduleName: 'Constitutional Law',
    }

    mocks.fetchSchedules
      .mockResolvedValueOnce({ items: [sampleSessions[0]], hasMore: true }) // CSE page 0
      .mockImplementationOnce(() => pendingLoadMore) // CSE page 1 (slow)
      .mockResolvedValueOnce({ items: [lawSession], hasMore: false }) // LAW page 0

    render(
      <MemoryRouter initialEntries={['/schedules?department=CSE']}>
        <Schedules />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Software Engineering')).toBeVisible()

    // Start Load More on CSE, then immediately switch department to LAW before CSE page 1 resolves
    fireEvent.click(screen.getByRole('button', { name: 'Load more sessions' }))
    fireEvent.change(screen.getByLabelText('Department'), { target: { value: 'LAW' } })

    expect(await screen.findByText('Constitutional Law')).toBeVisible()

    // Now resolve the stale CSE page 1 response — must NOT appear in LAW view!
    await act(async () => {
      resolveLoadMore({ items: [sampleSessions[1]], hasMore: false })
    })

    expect(screen.queryByText('Database Systems')).toBeNull()
    expect(screen.getByText('Constitutional Law')).toBeVisible()
  })

  it('warns in PlanStudyGroupModal when study-group API fails and pauses free slots when truncated', async () => {
    mocks.listStudyGroups.mockRejectedValueOnce(new Error('Study groups service down'))
    mocks.fetchAllSchedules.mockResolvedValue({ items: [sampleSessions[0]], truncated: true })

    render(
      <MemoryRouter initialEntries={['/schedules']}>
        <Schedules />
      </MemoryRouter>,
    )

    await screen.findByText('Lecture Timetable')
    fireEvent.click(screen.getByRole('button', { name: /Plan Study Group/i }))
    expect(await screen.findByRole('dialog')).toBeVisible()

    expect(await screen.findByText(/Study-group data unavailable/i)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible()

    fireEvent.change(screen.getByLabelText('Department', { selector: '#plan-dept' }), {
      target: { value: 'CSE' },
    })

    expect(await screen.findByText(/Timetable data for this broad selection was truncated/i)).toBeVisible()
  })

  it('pins and unpins complete weekly sessions even while a day or search filter is active', async () => {
    const seSun: LectureSession = {
      ...sampleSessions[0],
      id: '10',
      major: 'SE',
      day: 'Sun',
      room: 'F14',
    }
    const seTue: LectureSession = {
      ...sampleSessions[0],
      id: '11',
      major: 'SE',
      day: 'Tue',
      room: 'F18',
    }
    const csSun: LectureSession = {
      ...sampleSessions[0],
      id: '12',
      major: 'CS',
      day: 'Sun',
      room: 'S10',
    }
    const unrelatedLaw: LectureSession = {
      ...sampleSessions[0],
      id: '99',
      departmentCode: 'LAW',
      departmentName: 'Law',
      level: 'UGI',
      major: 'LAW',
      moduleCode: 'LAW101',
      moduleName: 'Constitutional Law',
      day: 'Wed',
    }

    mocks.fetchTimetablePreferences.mockResolvedValue({
      department: '',
      level: '',
      major: '',
      pinnedSessionIds: ['99'],
      outdated: false,
    })

    // Under ?tab=mine&day=Sun&search=F14, filtered view only shows Sunday sessions,
    // while unfiltered section & mine fetches return the full week (Sun + Tue + Wed).
    mocks.fetchAllSchedules.mockImplementation(async (filters) => {
      if (filters?.department === 'CSE' && filters?.major === 'SE') {
        return { items: [seSun, seTue], truncated: false }
      }
      if (filters?.mine && !filters?.day && !filters?.search) {
        return { items: [seSun, seTue, csSun, unrelatedLaw], truncated: false }
      }
      return { items: [seSun, csSun], truncated: false }
    })

    render(
      <MemoryRouter initialEntries={['/schedules?tab=mine&day=Sun&search=Software']}>
        <Schedules />
      </MemoryRouter>,
    )

    // Pin SE section while day=Sun and search=Software are active
    const pinBtn = await screen.findByRole('button', { name: /Use CSE · UGIII · SE/i })
    fireEvent.click(pinBtn)

    await waitFor(() => {
      expect(mocks.saveTimetablePreferences).toHaveBeenCalledWith(
        expect.objectContaining({
          pinnedSessionIds: ['99', '10', '11'], // Both Sun (10) AND Tue (11) saved, plus unrelated 99!
        }),
      )
    })

    // Now unpin CSE301 while still under active day=Sun & search filter -> removes BOTH 10 and 11, keeps 99
    mocks.saveTimetablePreferences.mockClear()
    const unpinBtn = await screen.findByRole('button', { name: /Unpin CSE301/i })
    fireEvent.click(unpinBtn)

    await waitFor(() => {
      expect(mocks.saveTimetablePreferences).toHaveBeenCalledWith(
        expect.objectContaining({
          pinnedSessionIds: ['99'],
        }),
      )
    })
  })

  it('never saves partial section preferences when complete weekly retrieval fails or is truncated', async () => {
    const seSun: LectureSession = { ...sampleSessions[0], id: '10', major: 'SE', day: 'Sun' }
    const csSun: LectureSession = { ...sampleSessions[0], id: '12', major: 'CS', day: 'Sun' }

    mocks.fetchAllSchedules.mockImplementation(async (filters) => {
      if (filters?.department === 'CSE' && filters?.major === 'SE') {
        return { items: [seSun], truncated: true }
      }
      return { items: [seSun, csSun], truncated: false }
    })

    render(
      <MemoryRouter initialEntries={['/schedules?tab=mine&day=Sun']}>
        <Schedules />
      </MemoryRouter>,
    )

    fireEvent.click(await screen.findByRole('button', { name: /Use CSE · UGIII · SE/i }))

    expect(
      await screen.findByText(/Could not save section selection because timetable results were incomplete/i),
    ).toBeVisible()
    expect(mocks.saveTimetablePreferences).not.toHaveBeenCalled()
  })
})

describe('TodaysLecturesCard personalized logic, holidays, errors & account switch', () => {
  it('uses personalized My Courses logic even when a saved cohort exists', async () => {
    mocks.fetchTimetablePreferences.mockResolvedValue({
      department: 'CSE',
      level: 'UGIII',
      major: 'SE',
      pinnedSessionIds: ['1'],
      outdated: false,
    })
    mocks.fetchAllSchedules.mockResolvedValueOnce({ items: [sampleSessions[0]], truncated: false })

    const sundayMorning = Date.parse('2026-12-13T08:00:00+03:00')
    render(
      <MemoryRouter>
        <TodaysLecturesCard userId="101" nowMs={sundayMorning} />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Software Engineering')).toBeVisible()
    expect(mocks.fetchAllSchedules).toHaveBeenCalledWith({ mine: true }, expect.any(AbortSignal))
    expect(screen.getByText(/Personalized My Courses & pinned sections/i)).toBeVisible()
  })

  it('respects verified holiday dates and displays University holiday notice', async () => {
    mocks.fetchScheduleMeta.mockResolvedValue({
      ...sampleMeta,
      term: {
        ...sampleTerm,
        startsOn: '2026-09-20',
        endsOn: '2027-01-15',
        holidays: ['2026-12-13'],
        datesConfigured: true,
      },
    })
    const sundayHoliday = Date.parse('2026-12-13T08:00:00+03:00')

    render(
      <MemoryRouter>
        <TodaysLecturesCard userId="101" nowMs={sundayHoliday} />
      </MemoryRouter>,
    )

    expect(await screen.findByText('University holiday')).toBeVisible()
  })

  it('shows an error message with Retry when schedule API fails and clears state on account switch', async () => {
    mocks.fetchAllSchedules.mockRejectedValueOnce(new Error('Network unavailable'))
    const sundayMorning = Date.parse('2026-12-13T08:00:00+03:00')

    const { rerender } = render(
      <MemoryRouter>
        <TodaysLecturesCard userId="101" nowMs={sundayMorning} />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Network unavailable')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible()

    // Switching to another account immediately clears prior error/data and reloads for user 202
    mocks.fetchAllSchedules.mockResolvedValueOnce({ items: [sampleSessions[1]], truncated: false })
    rerender(
      <MemoryRouter>
        <TodaysLecturesCard userId="202" nowMs={sundayMorning} />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Database Systems')).toBeVisible()
    expect(screen.queryByText('Network unavailable')).toBeNull()
  })

  it('hides ambiguous multi-section courses from confirmed dashboard lectures while keeping confirmed electives visible', async () => {
    const ambiguousSe: LectureSession = { ...sampleSessions[0], id: '10', major: 'SE', day: 'Sun' }
    const ambiguousCs: LectureSession = { ...sampleSessions[0], id: '11', major: 'CS', day: 'Sun' }
    const confirmedElective: LectureSession = {
      ...sampleSessions[1],
      id: '20',
      departmentCode: 'LAW',
      moduleCode: 'LAW101',
      moduleName: 'Constitutional Law',
      day: 'Sun',
      startTime: '11:00',
      endTime: '12:30',
    }
    mocks.fetchAllSchedules.mockResolvedValueOnce({
      items: [ambiguousSe, ambiguousCs, confirmedElective],
      truncated: false,
    })

    const sundayMorning = Date.parse('2026-12-13T08:00:00+03:00')
    render(
      <MemoryRouter>
        <TodaysLecturesCard userId="101" nowMs={sundayMorning} />
      </MemoryRouter>,
    )

    // Confirmed elective remains visible
    expect(await screen.findByText('Constitutional Law')).toBeVisible()
    // Ambiguous CSE301 is NOT presented as a confirmed lecture
    expect(screen.queryByText('Software Engineering')).toBeNull()
    // Notification with direct link to /schedules?tab=mine is shown
    expect(screen.getByText(/Section selection needed:/i)).toBeVisible()
    expect(screen.getByRole('link', { name: /Choose my section/i })).toHaveAttribute(
      'href',
      '/schedules?tab=mine',
    )
  })
})
