import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import NotificationsBell from '../src/components/NotificationsBell'
import ProposeClubModal from '../src/components/ProposeClubModal'

const mocks = vi.hoisted(() => ({
  user: { id: '101', displayName: 'Sara Ali' },
  fetchStudentDashboard: vi.fn(),
  listMyClubRequests: vi.fn(),
  submitClubRequest: vi.fn(),
}))

vi.mock('../src/lib/auth', () => ({
  useAuth: () => ({
    user: mocks.user,
    isLeader: false,
    isAdmin: false,
  }),
}))

vi.mock('../src/lib/studyGroups', async (original) => ({
  ...(await original<typeof import('../src/lib/studyGroups')>()),
  fetchStudentDashboard: mocks.fetchStudentDashboard,
}))

vi.mock('../src/lib/clubRequests', async (original) => ({
  ...(await original<typeof import('../src/lib/clubRequests')>()),
  listMyClubRequests: mocks.listMyClubRequests,
  submitClubRequest: mocks.submitClubRequest,
}))

beforeEach(() => {
  window.localStorage.clear()
  mocks.user = { id: '101', displayName: 'Sara Ali' }
  mocks.fetchStudentDashboard.mockReset()
  mocks.listMyClubRequests.mockReset()
  mocks.submitClubRequest.mockReset()

  mocks.fetchStudentDashboard.mockResolvedValue({
    clubs: [],
    upcomingGroups: [],
    announcements: [
      {
        id: '50',
        club_id: '7',
        club_name: 'Coding Club',
        title: 'Hackathon Registration Open',
        body: 'Register by Sunday',
        author_id: '2',
        author_name: 'Dr. Alan',
        created_at: '2026-12-10T10:00:00+03:00',
      },
    ],
  })
  mocks.listMyClubRequests.mockResolvedValue([])
  mocks.submitClubRequest.mockResolvedValue({
    id: '9',
    requesterId: '101',
    requesterName: 'Sara Ali',
    name: 'UKH Chess Society',
    category: 'Sports',
    shortDescription: 'Weekly tournaments',
    description: 'Open to all skill levels.',
    status: 'PENDING',
    reviewNote: '',
    createdClubId: null,
    createdAt: '2026-12-11T12:00:00+03:00',
    reviewedAt: null,
  })
})

describe('NotificationsBell', () => {
  it('shows unread announcement count, opens feed, and marks all read', async () => {
    render(
      <MemoryRouter>
        <NotificationsBell />
      </MemoryRouter>,
    )

    const bell = await screen.findByRole('button', { name: /Notifications \(1 unread\)/i })
    fireEvent.click(bell)

    expect(await screen.findByText('Hackathon Registration Open')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: /Mark all read/i }))

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Notifications' })).toBeVisible()
    })
    expect(screen.getByText(/read status is saved on this browser only/i)).toBeVisible()
  })

  it('ignores stale in-flight responses when switching accounts', async () => {
    let resolveOld!: (v: unknown) => void
    const oldPromise = new Promise((r) => {
      resolveOld = r
    })
    mocks.fetchStudentDashboard
      .mockReturnValueOnce(oldPromise)
      .mockResolvedValue({
        clubs: [],
        upcomingGroups: [],
        announcements: [
          {
            id: '99',
            club_id: '8',
            club_name: 'New Student Club',
            title: 'User B Announcement',
            body: 'Hello B',
            author_id: '3',
            author_name: 'Leader',
            created_at: '2026-12-11T10:00:00+03:00',
          },
        ],
      })

    const { rerender } = render(
      <MemoryRouter>
        <NotificationsBell />
      </MemoryRouter>,
    )

    // Switch to user 202 before user 101's request resolves
    mocks.user = { id: '202', displayName: 'Omar' }
    rerender(
      <MemoryRouter>
        <NotificationsBell />
      </MemoryRouter>,
    )

    // Now resolve the stale user 101 response
    resolveOld({
      clubs: [],
      upcomingGroups: [],
      announcements: [
        {
          id: '50',
          club_id: '7',
          club_name: 'Old Club',
          title: 'Stale User A Secret',
          body: 'Should never appear',
          author_id: '2',
          author_name: 'Leader',
          created_at: '2026-12-10T10:00:00+03:00',
        },
      ],
    })

    const bell = await screen.findByRole('button', { name: /Notifications \(1 unread\)/i })
    fireEvent.click(bell)
    expect(await screen.findByText('User B Announcement')).toBeVisible()
    expect(screen.queryByText('Stale User A Secret')).toBeNull()
  })
})

describe('ProposeClubModal (US-11)', () => {
  it('submits a new student club proposal and renders it under My Submitted Proposals', async () => {
    render(
      <MemoryRouter>
        <ProposeClubModal open={true} onClose={vi.fn()} />
      </MemoryRouter>,
    )

    fireEvent.change(screen.getByLabelText('Club Name'), {
      target: { value: 'UKH Chess Society' },
    })
    fireEvent.change(screen.getByLabelText('Category'), {
      target: { value: 'Sports' },
    })
    fireEvent.change(screen.getByLabelText('Short Summary (Optional)'), {
      target: { value: 'Weekly tournaments' },
    })
    fireEvent.change(screen.getByLabelText('Full Description & Mission'), {
      target: { value: 'Open to all skill levels.' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Submit Proposal' }))

    expect(await screen.findByText(/Your club proposal has been submitted/i)).toBeVisible()
    expect(screen.getByText('UKH Chess Society')).toBeVisible()
    expect(screen.getByText('PENDING')).toBeVisible()
  })

  it('shows an error notice with Retry when loading proposal history fails', async () => {
    mocks.listMyClubRequests.mockRejectedValueOnce(new Error('Proposals service offline'))
    render(
      <MemoryRouter>
        <ProposeClubModal open={true} onClose={vi.fn()} />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Proposals service offline')).toBeVisible()
    expect(screen.getByRole('button', { name: /Try again/i })).toBeVisible()
  })
})
