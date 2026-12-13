import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import Dashboard from '../src/pages/Dashboard'
import CampusNav from '../src/components/CampusNav'

const mocks = vi.hoisted(() => ({
  dashboard: vi.fn(),
  user: { id: '101', displayName: 'Sara Ali' },
  isLeader: false,
  isAdmin: false,
  logout: vi.fn(async () => {}),
}))

vi.mock('../src/lib/auth', () => ({ useAuth: () => mocks }))
vi.mock('../src/lib/profile', () => ({
  useMyProfile: () => ({ profile: { display_name: 'Sara Ali', email: 'sara@example.test' }, loading: false }),
}))
vi.mock('../src/lib/studyGroups', async (original) => ({
  ...(await original<typeof import('../src/lib/studyGroups')>()),
  fetchStudentDashboard: mocks.dashboard,
}))

beforeEach(() => {
  mocks.isLeader = false
  mocks.isAdmin = false
  mocks.dashboard.mockResolvedValue({
    clubs: [],
    upcomingGroups: [],
    announcements: [],
  })
})

it('orders personal meetings and excludes past, unrelated and cancelled sessions', async () => {
  const meeting = {
    status: 'scheduled' as const,
    is_organizer: true,
    is_member: true,
    meeting_at: '2099-05-20T10:00:00+03:00',
    topic: 'CSE301',
    description: '',
    location: 'Room 101',
    capacity: 5,
    organizer_id: '101',
    organizer_name: 'Sara Ali',
    club_id: null,
    club_name: null,
    member_count: 1,
  }
  mocks.dashboard.mockResolvedValue({
    clubs: [],
    announcements: [],
    upcomingGroups: [
      { ...meeting, id: '1', title: 'Later' },
      {
        ...meeting,
        id: '2',
        title: 'Earlier',
        meeting_at: '2099-05-19T10:00:00+03:00',
        is_organizer: false,
        is_member: true,
      },
      { ...meeting, id: '3', title: 'Old', meeting_at: '2020-01-01T10:00:00+03:00' },
      { ...meeting, id: '4', title: 'Cancelled', status: 'cancelled' },
      { ...meeting, id: '5', title: 'Unrelated', is_organizer: false, is_member: false },
    ],
  })
  render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>,
  )
  await screen.findByText('Earlier')
  expect(screen.getAllByRole('listitem').map((row) => row.querySelector('a')?.textContent)).toEqual(
    ['Earlier', 'Later'],
  )
  expect(screen.getByText('Later')).toHaveAttribute('href', '/study-groups/1')
})

it('offers a retry when dashboard loading fails', async () => {
  mocks.dashboard.mockRejectedValueOnce(new Error('offline'))
  render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>,
  )
  fireEvent.click(await screen.findByText('Try again'))
  expect(await screen.findByText('No announcements yet')).toBeVisible()
})

it('keeps management links role-specific and returns focus on Escape', () => {
  mocks.isLeader = true
  render(
    <MemoryRouter>
      <CampusNav />
    </MemoryRouter>,
  )
  const button = screen.getByRole('button', { name: 'Campus menu' })
  fireEvent.click(button)
  const link = screen.getByText('Club management')
  expect(screen.queryByText('Administration')).toBeNull()
  link.focus()
  fireEvent.keyDown(link, { key: 'Escape' })
  expect(button).toHaveFocus()
  expect(button).toHaveAttribute('aria-expanded', 'false')
})
