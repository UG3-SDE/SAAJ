import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthContext, type SessionUser } from '../src/lib/authContext'
import Clubs from '../src/pages/Clubs'
import ClubDetail from '../src/pages/ClubDetail'
import LeaderDashboard from '../src/pages/LeaderDashboard'
import StudyGroupDetail from '../src/pages/StudyGroupDetail'
import * as clubsLib from '../src/lib/clubs'
import * as studyGroupsLib from '../src/lib/studyGroups'

const LEADER_ID = '301'
const MEMBER_ID = '404'

const mockLeaderUser: SessionUser = { id: LEADER_ID, displayName: 'Sina Leader' }

const baseAuth = {
  user: mockLeaderUser,
  loading: false,
  isLeader: true,
  isAdmin: false,
  refreshSession: async () => {},
  login: async () => mockLeaderUser,
  register: async () => mockLeaderUser,
  activate: async () => mockLeaderUser,
  logout: async () => {},
  requestPasswordRecovery: async () => {},
  resetPassword: async () => {},
}

const sampleClubs: clubsLib.Club[] = [
  {
    id: 'club-movie',
    name: 'Demo Movie Club',
    category: 'Movie',
    short_description: 'Film screenings and cinematography.',
    description: 'Full description for movie club.',
    archived_at: null,
    member_count: 18,
    is_member: true,
    is_leader: true,
  },
  {
    id: 'club-eng',
    name: 'Demo Engineering Club',
    category: 'Engineering',
    short_description: 'Robotics and hardware workshops.',
    description: 'Full description for engineering club.',
    archived_at: null,
    member_count: 25,
    is_member: false,
    is_leader: false,
  },
  {
    id: 'club-sports',
    name: 'Demo Sports Club',
    category: 'Sports',
    short_description: 'Campus football and fitness.',
    description: 'Full description for sports club.',
    archived_at: null,
    member_count: 31,
    is_member: false,
    is_leader: false,
  },
  {
    id: 'club-med',
    name: 'Demo Medical Club',
    category: 'Medical',
    short_description: 'Clinical study circles.',
    description: 'Full description for medical club.',
    archived_at: null,
    member_count: 12,
    is_member: false,
    is_leader: false,
  },
  {
    id: 'club-archived',
    name: 'Archived Debate Society',
    category: 'Academic',
    short_description: 'Historical archived club.',
    description: 'Archived.',
    archived_at: '2026-01-10T00:00:00Z',
    member_count: 4,
    is_member: true,
    is_leader: false,
  },
]

describe('US-03 Club Discovery Directory', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('displays active clubs with counts, excludes archived clubs, filters by name/category, and resets filters', async () => {
    // Even if backend returned an archived club, discovery filters it out unconditionally
    vi.spyOn(clubsLib, 'listActiveClubs').mockResolvedValue(sampleClubs)

    render(
      <MemoryRouter initialEntries={['/clubs']}>
        <AuthContext.Provider value={baseAuth}>
          <Clubs />
        </AuthContext.Provider>
      </MemoryRouter>,
    )

    expect(await screen.findByText('Demo Movie Club')).toBeInTheDocument()
    expect(screen.getByText('Demo Engineering Club')).toBeInTheDocument()
    expect(screen.getByText('Demo Sports Club')).toBeInTheDocument()
    expect(screen.getByText('Demo Medical Club')).toBeInTheDocument()
    expect(screen.getByText(/18 members/i)).toBeInTheDocument()

    // Archived club and "Show archived clubs" toggle must NEVER appear in discovery (US-03 AC2)
    expect(screen.queryByText('Archived Debate Society')).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/archived/i)).not.toBeInTheDocument()

    // Filter by category
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'Engineering')
    expect(screen.getByText('Demo Engineering Club')).toBeInTheDocument()
    expect(screen.queryByText('Demo Movie Club')).not.toBeInTheDocument()

    // Combine with search that yields no matches -> clear empty state + Reset filters (US-03 AC3)
    const searchInput = screen.getByLabelText(/Search by name or category/i)
    await userEvent.type(searchInput, '   cinema  ')
    expect(await screen.findByRole('heading', { name: /No clubs match your search/i })).toBeInTheDocument()

    const resetButtons = screen.getAllByRole('button', { name: /Reset filters/i })
    await userEvent.click(resetButtons[resetButtons.length - 1])

    expect(searchInput).toHaveValue('')
    expect(screen.getByLabelText('Category')).toHaveValue('')
    expect(screen.getByText('Demo Movie Club')).toBeInTheDocument()
    expect(screen.getByText('Demo Engineering Club')).toBeInTheDocument()
  })

  it('distinguishes empty database state from loading failures', async () => {
    vi.spyOn(clubsLib, 'listActiveClubs').mockResolvedValueOnce([])
    const { unmount } = render(
      <MemoryRouter>
        <Clubs />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: /No active clubs available/i })).toBeInTheDocument()
    unmount()

    vi.spyOn(clubsLib, 'listActiveClubs').mockRejectedValueOnce(new Error('network down'))
    render(
      <MemoryRouter>
        <Clubs />
      </MemoryRouter>,
    )
    expect(await screen.findByText(/Could not load clubs/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

describe('Deferred US-11 removal & preserved US-05 / US-06 / US-10 capabilities', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('removes club-leader member roster and Remove Member UI while keeping description editing, announcements, and profile links', async () => {
    vi.spyOn(clubsLib, 'listClubs').mockResolvedValue(sampleClubs)
    vi.spyOn(clubsLib, 'fetchLeaders').mockResolvedValue([
      { user_id: LEADER_ID, display_name: 'Sina Leader' },
    ])
    vi.spyOn(clubsLib, 'fetchAnnouncements').mockResolvedValue([
      {
        id: 'ann-1',
        title: 'Screening Friday',
        body: 'Auditorium at 4pm.',
        created_at: '2026-12-01T12:00:00Z',
        updated_at: '2026-12-01T12:00:00Z',
        author_id: LEADER_ID,
        profiles: { display_name: 'Sina Leader' },
      },
    ])
    vi.spyOn(studyGroupsLib, 'listStudyGroups').mockResolvedValue([])

    render(
      <MemoryRouter initialEntries={['/clubs/club-movie']}>
        <AuthContext.Provider value={baseAuth}>
          <Routes>
            <Route path="/clubs/:id" element={<ClubDetail />} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Demo Movie Club' })).toBeInTheDocument()

    // US-05 & US-06 remain intact
    expect(screen.getByRole('heading', { name: /Edit club description/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Post an announcement/i })).toBeInTheDocument()
    expect(await screen.findByText('Screening Friday')).toBeInTheDocument()

    // Profile navigation links on leader name & announcement author (US-02 AC2)
    const leaderLinks = screen.getAllByRole('link', { name: 'Sina Leader' })
    expect(leaderLinks[0]).toHaveAttribute('href', `/profiles/${LEADER_ID}`)

    // Deferred US-11 member roster & Remove Member buttons must NOT exist
    expect(screen.queryByRole('heading', { name: /^Members$/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Remove .* from the club/i })).not.toBeInTheDocument()
    expect('removeMember' in clubsLib).toBe(false)
    expect('fetchMembers' in clubsLib).toBe(false)
  })

  it('does not advertise member management on LeaderDashboard', async () => {
    vi.spyOn(clubsLib, 'listClubs').mockResolvedValue(sampleClubs)
    render(
      <MemoryRouter>
        <LeaderDashboard />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: /Club leader dashboard/i })).toBeInTheDocument()
    expect(screen.queryByText(/manage\s+members/i)).not.toBeInTheDocument()
  })

  it('preserves US-10 study group organizer participant removal and links participants to profiles', async () => {
    vi.spyOn(studyGroupsLib, 'getStudyGroup').mockResolvedValue({
      id: '1',
      title: 'Software Engineering Prep',
      topic: 'CSE301',
      description: 'Exam review',
      meeting_at: '2027-01-15T12:00:00Z',
      location: 'Library Room 2',
      capacity: 5,
      organizer_id: LEADER_ID,
      organizer_name: 'Sina Leader',
      club_id: null,
      club_name: null,
      status: 'scheduled',
      member_count: 2,
      is_member: true,
      is_organizer: true,
    })
    vi.spyOn(studyGroupsLib, 'fetchGroupParticipants').mockResolvedValue([
      { user_id: LEADER_ID, display_name: 'Sina Leader' },
      { user_id: MEMBER_ID, display_name: 'Arman Student' },
    ])
    const removeSpy = vi.spyOn(studyGroupsLib, 'removeStudyGroupMember').mockResolvedValue()

    render(
      <MemoryRouter initialEntries={['/study-groups/1']}>
        <AuthContext.Provider value={baseAuth}>
          <Routes>
            <Route path="/study-groups/:id" element={<StudyGroupDetail />} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Software Engineering Prep' })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Arman Student' })).toHaveAttribute(
      'href',
      `/profiles/${MEMBER_ID}`,
    )

    // US-10 Remove button remains active for study group organizers
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await waitFor(() => {
      expect(removeSpy).toHaveBeenCalledWith('1', MEMBER_ID)
    })
  })
})
