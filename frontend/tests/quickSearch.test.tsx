import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import CampusNav from '../src/components/CampusNav'

const mocks = vi.hoisted(() => ({
  fetchSchedules: vi.fn(),
  listClubs: vi.fn(),
  searchStudyGroups: vi.fn(),
}))

vi.mock('../src/lib/auth', () => ({
  useAuth: () => ({
    user: { id: '101', displayName: 'Sara Ali' },
    isLeader: false,
    isAdmin: false,
    logout: vi.fn(async () => {}),
  }),
}))

vi.mock('../src/lib/schedules', async (original) => ({
  ...(await original<typeof import('../src/lib/schedules')>()),
  fetchSchedules: mocks.fetchSchedules,
}))

vi.mock('../src/lib/clubs', async (original) => ({
  ...(await original<typeof import('../src/lib/clubs')>()),
  listClubs: mocks.listClubs,
}))

vi.mock('../src/lib/studyGroups', async (original) => ({
  ...(await original<typeof import('../src/lib/studyGroups')>()),
  searchStudyGroups: mocks.searchStudyGroups,
}))

beforeEach(() => {
  mocks.fetchSchedules.mockReset()
  mocks.listClubs.mockReset()
  mocks.searchStudyGroups.mockReset()

  mocks.fetchSchedules.mockResolvedValue({
    items: [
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
    ],
    hasMore: false,
  })
  mocks.listClubs.mockResolvedValue([
    {
      id: '10',
      name: 'Robotics Club',
      category: 'Technology',
      description: 'Building autonomous robots',
      short_description: 'Robots',
      member_count: 14,
      is_member: true,
      is_leader: false,
      archived_at: null,
    },
  ])
  mocks.searchStudyGroups.mockResolvedValue([
    {
      id: '20',
      title: 'Algorithms Prep',
      topic: 'CSE301',
      description: 'Graphs',
      meeting_at: '2099-05-20T10:00:00+03:00',
      location: 'Room F14',
      capacity: 6,
      status: 'scheduled',
      organizer_id: '101',
      organizer_name: 'Sara',
      club_id: null,
      club_name: null,
      member_count: 2,
      is_member: false,
      is_organizer: false,
    },
  ])
})

describe('Global Quick Search (Ctrl+K)', () => {
  it('opens with Ctrl+K, searches lectures, clubs, and study groups, and navigates on Enter', async () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <CampusNav />
        <Routes>
          <Route path="/dashboard" element={<div>Dashboard View</div>} />
          <Route path="/clubs/:id" element={<div>Club Detail View</div>} />
          <Route path="/schedules" element={<div>Schedules View</div>} />
        </Routes>
      </MemoryRouter>,
    )

    // Press Ctrl+K anywhere in the portal
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    expect(await screen.findByRole('dialog', { name: 'Quick campus search' })).toBeVisible()
    expect(screen.getByText('Free Rooms Now')).toBeVisible()

    // Search for a lecture / club
    const searchInput = screen.getByLabelText('Search campus')
    fireEvent.change(searchInput, { target: { value: 'Robotics' } })

    expect(await screen.findByText('Robotics Club')).toBeVisible()

    // Press Enter on top result -> navigates to Club Detail
    fireEvent.keyDown(searchInput, { key: 'Enter' })
    expect(await screen.findByText('Club Detail View')).toBeVisible()
  })

  it('closes on Escape key', async () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <CampusNav />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Quick search' }))
    expect(await screen.findByRole('dialog', { name: 'Quick campus search' })).toBeVisible()

    fireEvent.keyDown(screen.getByLabelText('Search campus'), { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Quick campus search' })).toBeNull()
  })
})
