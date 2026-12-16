import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthContext, type SessionUser } from '../src/lib/authContext'
import Account from '../src/pages/Account'
import EditProfile from '../src/pages/EditProfile'
import StudentProfile from '../src/pages/StudentProfile'
import { ProtectedRoute } from '../src/components/ProtectedRoute'
import {
  isValidProfileId,
  type MyProfile,
  type StudentProfile as StudentProfileModel,
} from '../src/lib/profile'
import { normalizeEntry, profileSchema } from '../src/lib/schemas'
import * as profileLib from '../src/lib/profile'

const USER_A_ID = '101'
const USER_B_ID = '202'

const mockUserA: SessionUser = {
  id: USER_A_ID,
  displayName: 'Arya Kareem',
}

const mockDepartments = ['Undeclared', 'Computer Science', 'Engineering']

function renderWithAuth(
  ui: React.ReactNode,
  user: SessionUser | null = mockUserA,
  initialEntries = ['/account'],
) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthContext.Provider
        value={{
          user,
          loading: false,
          isLeader: false,
          isAdmin: false,
          refreshSession: async () => {},
          login: async () => mockUserA,
          register: async () => mockUserA,
          activate: async () => mockUserA,
          logout: async () => {},
          requestPasswordRecovery: async () => {},
          resetPassword: async () => {},
        }}
      >
        {ui}
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

describe('US-02 Profile schema & normalization', () => {
  it('trims and collapses whitespace and rejects case-insensitive duplicate courses/interests', () => {
    expect(normalizeEntry('  CSE301   Software   Engineering  ')).toBe('CSE301 Software Engineering')

    const ok = profileSchema.safeParse({
      displayName: '  Arya   Kareem ',
      department: 'Computer Science',
      yearOfStudy: 3,
      courses: ['  CSE301  Software  ', 'MAT201 Linear Algebra'],
      interests: ['  Robotics ', 'Film Studies'],
    })
    expect(ok.success).toBe(true)
    if (ok.success) {
      expect(ok.data.displayName).toBe('Arya Kareem')
      expect(ok.data.courses).toEqual(['CSE301 Software', 'MAT201 Linear Algebra'])
      expect(ok.data.interests).toEqual(['Robotics', 'Film Studies'])
    }

    const dupCourse = profileSchema.safeParse({
      displayName: 'Arya',
      department: 'Computer Science',
      yearOfStudy: 3,
      courses: ['CSE301', '  cse301  '],
      interests: [],
    })
    expect(dupCourse.success).toBe(false)

    const dupInterest = profileSchema.safeParse({
      displayName: 'Arya',
      department: 'Computer Science',
      yearOfStudy: 3,
      courses: [],
      interests: ['Chess', 'CHESS'],
    })
    expect(dupInterest.success).toBe(false)
  })

  it('rejects overlong items, excessive counts, and validates positive decimal Long IDs', () => {
    expect(
      profileSchema.safeParse({
        displayName: 'Arya',
        department: 'Engineering',
        yearOfStudy: 2,
        courses: ['x'.repeat(51)],
        interests: [],
      }).success,
    ).toBe(false)

    expect(
      profileSchema.safeParse({
        displayName: 'Arya',
        department: 'Engineering',
        yearOfStudy: 2,
        courses: Array.from({ length: 21 }, (_, i) => `Course ${i}`),
        interests: [],
      }).success,
    ).toBe(false)

    expect(isValidProfileId(USER_A_ID)).toBe(true)
    expect(isValidProfileId('9007199254740993')).toBe(true)
    expect(isValidProfileId('0')).toBe(false)
    expect(isValidProfileId('-5')).toBe(false)
    expect(isValidProfileId('not-a-valid-id')).toBe(false)
  })
})

describe('US-02 Account, EditProfile & StudentProfile views', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('displays empty states and owner-only email on My Account', async () => {
    const emptyProfile: MyProfile = {
      id: USER_A_ID,
      display_name: 'Arya Kareem',
      department_name: null,
      year_of_study: null,
      courses: [],
      interests: [],
      email: 'private.student.a@example.test',
    }
    vi.spyOn(profileLib, 'fetchMyProfile').mockResolvedValue(emptyProfile)
    vi.spyOn(profileLib, 'fetchDepartments').mockResolvedValue(mockDepartments)

    renderWithAuth(<Account />)

    expect(await screen.findByRole('heading', { name: 'Arya Kareem' })).toBeInTheDocument()
    expect(screen.getByText('private.student.a@example.test')).toBeInTheDocument()
    expect(screen.getAllByText('Department not specified').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Academic year not specified').length).toBeGreaterThan(0)
    expect(screen.getByText('No courses added yet.')).toBeInTheDocument()
    expect(screen.getByText('No interests added yet.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Edit profile/i })).toHaveAttribute('href', '/account/edit')
  })

  it('edits display name, department, year, adds/removes courses & interests, prevents duplicates, and saves', async () => {
    const initial: MyProfile = {
      id: USER_A_ID,
      display_name: 'Arya',
      department_name: 'Undeclared',
      year_of_study: 1,
      courses: ['MAT101 Calculus'],
      interests: ['Reading'],
      email: 'private.student.a@example.test',
    }
    vi.spyOn(profileLib, 'fetchMyProfile').mockResolvedValue(initial)
    vi.spyOn(profileLib, 'fetchDepartments').mockResolvedValue(mockDepartments)
    const saveSpy = vi.spyOn(profileLib, 'saveMyProfile').mockResolvedValue(initial)

    renderWithAuth(
      <Routes>
        <Route path="/account/edit" element={<EditProfile />} />
        <Route path="/account" element={<Account />} />
      </Routes>,
      mockUserA,
      ['/account/edit'],
    )

    const nameInput = await screen.findByLabelText('Display name')
    await waitFor(() => expect(nameInput).toHaveValue('Arya'))
    await userEvent.clear(nameInput)
    await userEvent.type(nameInput, '  Arya   Kareem  ')

    await userEvent.selectOptions(screen.getByLabelText('Department'), 'Computer Science')
    await userEvent.selectOptions(screen.getByLabelText('Academic year'), '3')

    await userEvent.click(screen.getByRole('button', { name: 'Remove course MAT101 Calculus' }))
    expect(screen.queryByText('MAT101 Calculus')).not.toBeInTheDocument()

    const courseInput = screen.getByLabelText('Courses')
    await userEvent.type(courseInput, '  CSE301   Software Engineering {Enter}')
    expect(screen.getByText('CSE301 Software Engineering')).toBeInTheDocument()

    await userEvent.type(courseInput, 'cse301 software engineering')
    await userEvent.click(screen.getByRole('button', { name: /Add course/i }))
    expect(await screen.findByText(/already on your profile/i)).toBeInTheDocument()
    await userEvent.clear(courseInput)

    const interestInput = screen.getByLabelText('Interests')
    await userEvent.type(interestInput, '  Robotics ')
    await userEvent.click(screen.getByRole('button', { name: /Add interest/i }))
    expect(screen.getByText('Robotics')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Save changes/i }))

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith({
        displayName: 'Arya Kareem',
        department: 'Computer Science',
        yearOfStudy: 3,
        courses: ['CSE301 Software Engineering'],
        interests: ['Reading', 'Robotics'],
      })
    })
  })

  it('preserves unsaved form input when saving fails', async () => {
    vi.spyOn(profileLib, 'fetchMyProfile').mockResolvedValue({
      id: USER_A_ID,
      display_name: 'Arya',
      department_name: 'Undeclared',
      year_of_study: 1,
      courses: [],
      interests: [],
      email: 'private.student.a@example.test',
    })
    vi.spyOn(profileLib, 'fetchDepartments').mockResolvedValue(mockDepartments)
    vi.spyOn(profileLib, 'saveMyProfile').mockRejectedValue(new Error('Network timeout while saving.'))

    renderWithAuth(<EditProfile />, mockUserA, ['/account/edit'])

    const nameInput = await screen.findByLabelText('Display name')
    await userEvent.clear(nameInput)
    await userEvent.type(nameInput, 'Unsaved Name')
    await userEvent.type(screen.getByLabelText('Courses'), 'Operating Systems{Enter}')

    await userEvent.click(screen.getByRole('button', { name: /Save changes/i }))

    expect(await screen.findByText('Network timeout while saving.')).toBeInTheDocument()
    expect(screen.getByLabelText('Display name')).toHaveValue('Unsaved Name')
    expect(screen.getByText('Operating Systems')).toBeInTheDocument()
  })

  it("views another student's permitted profile without exposing email or Edit Profile button", async () => {
    const peerProfile: StudentProfileModel = {
      id: USER_B_ID,
      display_name: 'Dara Ahmed',
      department_name: 'Engineering',
      year_of_study: 4,
      courses: ['Thermodynamics', 'Control Systems'],
      interests: ['Football', '3D Printing'],
    }
    vi.spyOn(profileLib, 'fetchProfile').mockResolvedValue(peerProfile)

    renderWithAuth(
      <Routes>
        <Route path="/profiles/:id" element={<StudentProfile />} />
      </Routes>,
      mockUserA,
      [`/profiles/${USER_B_ID}`],
    )

    expect(await screen.findByRole('heading', { name: 'Dara Ahmed' })).toBeInTheDocument()
    expect(screen.getAllByText('Engineering').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Year 4').length).toBeGreaterThan(0)
    expect(screen.getByText('Thermodynamics')).toBeInTheDocument()
    expect(screen.getByText('Football')).toBeInTheDocument()

    expect(screen.queryByText(/@/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Edit profile/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /View my account/i })).not.toBeInTheDocument()
  })

  it('handles invalid profile IDs, nonexistent profiles, network errors, and anonymous redirects', async () => {
    const { unmount } = renderWithAuth(
      <Routes>
        <Route path="/profiles/:id" element={<StudentProfile />} />
      </Routes>,
      mockUserA,
      ['/profiles/not-a-number'],
    )
    expect(await screen.findByRole('heading', { name: 'Student profile not found' })).toBeInTheDocument()
    unmount()

    vi.spyOn(profileLib, 'fetchProfile').mockResolvedValueOnce(null)
    const { unmount: unmount2 } = renderWithAuth(
      <Routes>
        <Route path="/profiles/:id" element={<StudentProfile />} />
      </Routes>,
      mockUserA,
      [`/profiles/${USER_B_ID}`],
    )
    expect(await screen.findByRole('heading', { name: 'Student profile not found' })).toBeInTheDocument()
    unmount2()

    vi.spyOn(profileLib, 'fetchProfile').mockRejectedValueOnce(new Error('offline'))
    const { unmount: unmount3 } = renderWithAuth(
      <Routes>
        <Route path="/profiles/:id" element={<StudentProfile />} />
      </Routes>,
      mockUserA,
      [`/profiles/${USER_B_ID}`],
    )
    expect(await screen.findByText(/Could not load this student profile/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    unmount3()

    renderWithAuth(
      <Routes>
        <Route
          path="/profiles/:id"
          element={
            <ProtectedRoute>
              <StudentProfile />
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<div>Login screen</div>} />
      </Routes>,
      null,
      [`/profiles/${USER_B_ID}`],
    )
    expect(await screen.findByText('Login screen')).toBeInTheDocument()
  })
})
