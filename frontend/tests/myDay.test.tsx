import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import MyDay from '../src/components/academic-calendar/MyDay'
import { baghdadIsoToMs } from '../src/lib/academic-calendar'
import type { LectureSession, ScheduleMeta, TimetablePreferences } from '../src/lib/schedules'
import type { StudyGroup } from '../src/lib/studyGroups'

const mocks = vi.hoisted(() => ({
  fetchScheduleMeta: vi.fn<() => Promise<ScheduleMeta>>(),
  fetchTimetablePreferences: vi.fn<() => Promise<TimetablePreferences>>(),
  fetchAllSchedules: vi.fn(),
  listMyStudyGroups: vi.fn<() => Promise<StudyGroup[]>>(),
}))

vi.mock('../src/lib/schedules', async (original) => {
  const actual = await original<typeof import('../src/lib/schedules')>()
  return {
    ...actual,
    fetchScheduleMeta: mocks.fetchScheduleMeta,
    fetchTimetablePreferences: mocks.fetchTimetablePreferences,
    fetchAllSchedules: mocks.fetchAllSchedules,
  }
})

vi.mock('../src/lib/studyGroups', async (original) => {
  const actual = await original<typeof import('../src/lib/studyGroups')>()
  return {
    ...actual,
    listMyStudyGroups: mocks.listMyStudyGroups,
  }
})

const BASE_META: ScheduleMeta = {
  termLabel: 'AY26–27 Semester I',
  departments: [
    {
      code: 'CSE',
      name: 'Computer Science & Engineering',
      levels: [{ level: 'UG3', majors: ['SE Sec1', 'SE Sec2'] }],
    },
  ],
  days: ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'],
  totalSessions: 2,
  term: {
    code: 'AY26-27-S1',
    label: 'AY26–27 Semester I',
    academicYear: '2026-2027',
    semester: 'Semester I',
    version: 'V08',
    startsOn: null,
    endsOn: null,
    holidays: [],
    datesConfigured: false,
  },
}

const LECTURE_1: LectureSession = {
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
}

const LECTURE_2: LectureSession = {
  id: '102',
  departmentCode: 'CSE',
  departmentName: 'Computer Science & Engineering',
  level: 'UG3',
  major: 'SE Sec1',
  day: 'Sat',
  startTime: '12:00',
  endTime: '13:30',
  byAppointment: false,
  moduleCode: 'CSE302',
  moduleName: 'Computer Networks',
  credits: '15',
  moduleLeader: 'Dr. Dana',
  room: 'W19',
}

const GROUP_SATURDAY: StudyGroup = {
  id: '55',
  title: 'Networks Exam Prep',
  topic: 'CSE302',
  description: 'Reviewing TCP/IP',
  meeting_at: '2026-12-12T14:00:00+03:00',
  location: 'Library Room 3',
  capacity: 6,
  status: 'scheduled',
  organizer_id: '1',
  organizer_name: 'Aland',
  club_id: null,
  club_name: null,
  member_count: 3,
  is_member: true,
  is_organizer: true,
}

beforeEach(() => {
  localStorage.clear()
  mocks.fetchScheduleMeta.mockResolvedValue(BASE_META)
  mocks.fetchTimetablePreferences.mockResolvedValue({
    department: 'CSE',
    level: 'UG3',
    major: 'SE Sec1',
    pinnedSessionIds: ['101', '102'],
    outdated: false,
  })
  mocks.fetchAllSchedules.mockResolvedValue({
    items: [LECTURE_1, LECTURE_2],
    total: 2,
    truncated: false,
  })
  mocks.listMyStudyGroups.mockResolvedValue([GROUP_SATURDAY])
})

describe('MyDay', () => {
  it('renders daily summary, Next Up countdown, unified timeline, gap card, and EventDetailsModal', async () => {
    const nowMs = baghdadIsoToMs('2026-12-12', '08:35') // 25 min before 09:00 lecture
    render(
      <MemoryRouter>
        <MyDay userId="1" nowMs={nowMs} />
      </MemoryRouter>,
    )

    expect(await screen.findByText(/Next up — in 25 min/i)).toBeVisible()
    expect(screen.getAllByText(/Software Engineering/i).length).toBeGreaterThan(0)
    expect(screen.getByText(/Networks Exam Prep/i)).toBeVisible()
    expect(screen.getByText(/1 hr 30 min timetable gap/i)).toBeVisible()

    // Clicking an event opens the accessible details modal and Escape closes it
    fireEvent.click(screen.getByRole('button', { name: /View lecture details/i }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toBeVisible()
    expect(within(dialog).getByText('Dr. Alan')).toBeVisible()

    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })

  it('preserves study groups and offers Retry when lectures fail to load', async () => {
    mocks.fetchAllSchedules.mockRejectedValueOnce(new Error('Timetable service offline'))
    const nowMs = baghdadIsoToMs('2026-12-12', '10:00')
    render(
      <MemoryRouter>
        <MyDay userId="1" nowMs={nowMs} />
      </MemoryRouter>,
    )

    expect(await screen.findByText(/Lectures unavailable/i)).toBeVisible()
    expect(screen.getAllByText(/Networks Exam Prep/i).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: /Try again/i })).toBeVisible()
  })

  it('hides ambiguous multi-section courses and links to section selection', async () => {
    const sec1 = { ...LECTURE_1, id: '201', major: 'SE Sec1' }
    const sec2 = { ...LECTURE_1, id: '202', major: 'SE Sec2', startTime: '11:00', endTime: '12:30' }
    mocks.fetchAllSchedules.mockResolvedValueOnce({
      items: [sec1, sec2, LECTURE_2],
      total: 3,
      truncated: false,
    })
    mocks.listMyStudyGroups.mockResolvedValueOnce([])

    const nowMs = baghdadIsoToMs('2026-12-12', '08:00')
    render(
      <MemoryRouter>
        <MyDay userId="1" nowMs={nowMs} />
      </MemoryRouter>,
    )

    expect(await screen.findByText(/CSE301 has multiple sections/i)).toBeVisible()
    const selectLink = screen.getByRole('link', { name: /Select sections/i })
    expect(selectLink).toHaveAttribute('href', '/schedules?tab=mine')
    expect(screen.getAllByText(/Computer Networks/i).length).toBeGreaterThan(0)
    expect(screen.queryByText(/Software Engineering/i)).toBeNull()
  })

  it('includes Friday study groups in the next-day preview', async () => {
    const fridayGroup: StudyGroup = {
      ...GROUP_SATURDAY,
      id: '99',
      title: 'Friday Capstone Sync',
      meeting_at: '2026-12-11T15:00:00+03:00', // Friday
    }
    mocks.fetchAllSchedules.mockResolvedValueOnce({ items: [], total: 0, truncated: false })
    mocks.fetchTimetablePreferences.mockResolvedValueOnce({
      department: '',
      level: '',
      major: '',
      pinnedSessionIds: [],
      outdated: false,
    })
    mocks.listMyStudyGroups.mockResolvedValueOnce([fridayGroup])

    const thursdayEvening = baghdadIsoToMs('2026-12-10', '18:00')
    render(
      <MemoryRouter>
        <MyDay userId="1" nowMs={thursdayEvening} />
      </MemoryRouter>,
    )

    expect(await screen.findAllByText(/Friday Capstone Sync/i)).not.toHaveLength(0)
  })

  it('clears previous account events immediately on account switch', async () => {
    const nowMs = baghdadIsoToMs('2026-12-12', '08:30')
    const { rerender } = render(
      <MemoryRouter>
        <MyDay userId="user-a" nowMs={nowMs} />
      </MemoryRouter>,
    )
    expect(await screen.findByText(/Networks Exam Prep/i)).toBeVisible()

    mocks.fetchTimetablePreferences.mockResolvedValueOnce({
      department: '',
      level: '',
      major: '',
      pinnedSessionIds: [],
      outdated: false,
    })
    mocks.fetchAllSchedules.mockResolvedValueOnce({ items: [], total: 0, truncated: false })
    mocks.listMyStudyGroups.mockResolvedValueOnce([])

    rerender(
      <MemoryRouter>
        <MyDay userId="user-b" nowMs={nowMs} />
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.queryByText(/Networks Exam Prep/i)).toBeNull()
    })
    expect(await screen.findByText(/Choose your courses or timetable section/i)).toBeVisible()
  })

  it('disables Plan study group for expired timetable gaps', async () => {
    // 11:00 is AFTER the 10:30 gap start (between 09:00-10:30 and 12:00-13:30)
    const nowMs = baghdadIsoToMs('2026-12-12', '11:00')
    render(
      <MemoryRouter>
        <MyDay userId="1" nowMs={nowMs} />
      </MemoryRouter>,
    )

    const passedBtn = await screen.findByRole('button', { name: /Gap passed/i })
    expect(passedBtn).toBeDisabled()
  })

  it('flags incomplete data instead of presenting estimated free gaps when lectures fail', async () => {
    mocks.fetchAllSchedules.mockRejectedValueOnce(new Error('Timetable service offline'))
    const nowMs = baghdadIsoToMs('2026-12-12', '08:00')
    render(
      <MemoryRouter>
        <MyDay userId="1" nowMs={nowMs} />
      </MemoryRouter>,
    )

    expect(await screen.findByText(/Incomplete data/i)).toBeVisible()
  })
})
