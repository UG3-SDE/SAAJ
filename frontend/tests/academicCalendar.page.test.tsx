import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AcademicCalendar from '../src/pages/AcademicCalendar'
import { baghdadParts } from '../src/lib/academic-calendar'
import type { LectureSession, ScheduleMeta, TimetablePreferences } from '../src/lib/schedules'
import type { StudyGroup } from '../src/lib/studyGroups'

const mocks = vi.hoisted(() => ({
  user: { id: '1', displayName: 'Aland Ali' },
  fetchScheduleMeta: vi.fn<() => Promise<ScheduleMeta>>(),
  fetchTimetablePreferences: vi.fn<() => Promise<TimetablePreferences>>(),
  fetchAllSchedules: vi.fn(),
  listMyStudyGroups: vi.fn<() => Promise<StudyGroup[]>>(),
}))

vi.mock('../src/lib/auth', () => ({
  useAuth: () => ({ user: mocks.user, isLeader: false, isAdmin: false }),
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
      levels: [{ level: 'UG3', majors: ['SE Sec1'] }],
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

const LECTURE_SAT: LectureSession = {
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

function makeTodayGroup(overrides: Partial<StudyGroup> = {}): StudyGroup {
  const todayIso = baghdadParts(Date.now()).dateIso
  return {
    id: '55',
    title: 'Algorithms Practice',
    topic: 'CSE301',
    description: 'Practice session',
    meeting_at: `${todayIso}T15:00:00+03:00`,
    location: 'Library Room 4',
    capacity: 6,
    status: 'scheduled',
    organizer_id: '1',
    organizer_name: 'Aland Ali',
    club_id: null,
    club_name: null,
    member_count: 3,
    is_member: true,
    is_organizer: true,
    ...overrides,
  }
}

beforeEach(() => {
  localStorage.clear()
  // Default desktop width so initial view is 'week'
  Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true })
  mocks.fetchScheduleMeta.mockResolvedValue(BASE_META)
  mocks.fetchTimetablePreferences.mockResolvedValue({
    department: 'CSE',
    level: 'UG3',
    major: 'SE Sec1',
    pinnedSessionIds: ['101'],
    outdated: false,
  })
  mocks.fetchAllSchedules.mockResolvedValue({
    items: [LECTURE_SAT],
    total: 1,
    truncated: false,
  })
  mocks.listMyStudyGroups.mockResolvedValue([makeTodayGroup()])
})

describe('AcademicCalendar page (/calendar)', () => {
  it('renders combined lectures and study groups, supports view switching and category filters', async () => {
    render(
      <MemoryRouter>
        <AcademicCalendar />
      </MemoryRouter>,
    )

    expect(await screen.findByText(/Software Engineering/i)).toBeVisible()
    expect(screen.getByText(/Algorithms Practice/i)).toBeVisible()

    // Toggle Lectures off -> only Study groups remain
    fireEvent.click(screen.getByRole('button', { name: /^Lectures$/i }))
    expect(screen.queryByText(/Software Engineering/i)).toBeNull()
    expect(screen.getByText(/Algorithms Practice/i)).toBeVisible()

    // Toggle Lectures back on and switch to Agenda view
    fireEvent.click(screen.getByRole('button', { name: /^Lectures$/i }))
    fireEvent.click(screen.getByRole('button', { name: /^Agenda$/i }))
    expect(await screen.findByLabelText('Academic calendar agenda')).toBeVisible()
    expect(screen.getAllByText(/Software Engineering/i).length).toBeGreaterThan(0)

    // Switch to Month view
    fireEvent.click(screen.getByRole('button', { name: /^Month$/i }))
    expect(screen.getAllByText('Sat').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Fri').length).toBeGreaterThan(0)

    // Click an event to open EventDetailsModal and close on Escape
    fireEvent.click(screen.getAllByText(/Algorithms Practice/i)[0])
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Library Room 4/i)).toBeVisible()
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })

  it('preserves lectures when study groups fail to load and offers Retry', async () => {
    mocks.listMyStudyGroups.mockRejectedValueOnce(new Error('Study groups down'))
    render(
      <MemoryRouter>
        <AcademicCalendar />
      </MemoryRouter>,
    )

    expect(await screen.findByText(/Study groups unavailable/i)).toBeVisible()
    expect(screen.getByText(/Software Engineering/i)).toBeVisible()
    expect(screen.getByRole('button', { name: /Try again/i })).toBeVisible()
  })

  it('disables .ics export when lecture results are truncated', async () => {
    mocks.fetchAllSchedules.mockResolvedValueOnce({
      items: [LECTURE_SAT],
      total: 1000,
      truncated: true,
    })
    render(
      <MemoryRouter>
        <AcademicCalendar />
      </MemoryRouter>,
    )

    expect(await screen.findByText(/reached the pagination limit/i)).toBeVisible()
    expect(screen.getByRole('button', { name: /Export \.ics/i })).toBeDisabled()
  })

  it('keeps university-wide timetable link visible', async () => {
    render(
      <MemoryRouter>
        <AcademicCalendar />
      </MemoryRouter>,
    )

    const link = await screen.findByRole('link', { name: /Browse university-wide Timetables/i })
    expect(link).toHaveAttribute('href', '/schedules')
  })

  it('preserves scheduling conflict badges even when Lectures category filter is hidden', async () => {
    const todayIso = baghdadParts(Date.now()).dateIso
    const acDay = baghdadParts(Date.now()).academicDay ?? 'Sat'
    // Lecture on today's academic day 09:00-10:30, study group starting inside it at 09:30
    mocks.fetchAllSchedules.mockResolvedValueOnce({
      items: [{ ...LECTURE_SAT, day: acDay, startTime: '09:00', endTime: '10:30' }],
      total: 1,
      truncated: false,
    })
    mocks.listMyStudyGroups.mockResolvedValueOnce([
      makeTodayGroup({
        title: 'Conflicting Study Session',
        meeting_at: `${todayIso}T09:30:00+03:00`,
      }),
    ])

    render(
      <MemoryRouter>
        <AcademicCalendar />
      </MemoryRouter>,
    )

    expect(await screen.findByText(/Conflicting Study Session/i)).toBeVisible()
    // Hide Lectures visually — conflict badge on the study group MUST remain visible
    fireEvent.click(screen.getByRole('button', { name: /^Lectures$/i }))
    expect(screen.queryByText(/Software Engineering/i)).toBeNull()
    expect(screen.getByText(/Conflicting Study Session/i)).toBeVisible()
    if (baghdadParts(Date.now()).academicDay) {
      expect(screen.getByText(/^Conflict$/i)).toBeVisible()
    }
  })
})
