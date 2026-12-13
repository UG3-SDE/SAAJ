import { useState } from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import {
  ApiError,
  apiRequest,
  collectPages,
  invalidateCsrfToken,
  setUnauthorizedListener,
} from '../src/lib/api'
import { AuthContext } from '../src/lib/authContext'
import { AuthProvider, useAuth } from '../src/lib/auth'
import { ForgotPassword, Login, Register, UpdatePassword } from '../src/pages/AuthPages'
import AdminDashboard from '../src/pages/AdminDashboard'
import * as adminLib from '../src/lib/admin'
import * as clubsLib from '../src/lib/clubs'

function jsonResponse(status: number, body?: unknown, contentType = 'application/json') {
  return new Response(body !== undefined ? JSON.stringify(body) : null, {
    status,
    headers: body !== undefined ? { 'content-type': contentType } : {},
  })
}

describe('Centralized REST API client (api.ts)', () => {
  afterEach(() => {
    invalidateCsrfToken()
    setUnauthorizedListener(null)
    vi.restoreAllMocks()
  })

  it('keeps directory filters and requests subsequent pages until hasMore clears', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse(200, { items: ['first'], hasMore: true }))
      .mockResolvedValueOnce(jsonResponse(200, { items: ['last'], hasMore: false }))
    expect(await collectPages('/api/clubs?scope=active&size=1')).toEqual(['first', 'last'])
    expect(fetchSpy.mock.calls.map(([url]) => url)).toEqual([
      '/api/clubs?scope=active&size=1', '/api/clubs?scope=active&size=1&page=1',
    ])
  })

  it('fetches CSRF token before mutating requests and sends credentials: same-origin', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse(200, {
          token: 'csrf-secret-1',
          headerName: 'X-CSRF-TOKEN',
          parameterName: '_csrf',
        }),
      )
      .mockResolvedValueOnce(jsonResponse(200, { clubId: '1', member: true, memberCount: 5 }))

    const res = await apiRequest<{ member: boolean }>('/api/clubs/1/join', { method: 'POST' })
    expect(res.member).toBe(true)
    expect(fetchSpy).toHaveBeenCalledTimes(2)
    expect(fetchSpy.mock.calls[0][0]).toBe('/api/auth/csrf')
    const [, postInit] = fetchSpy.mock.calls[1]
    expect(postInit?.credentials).toBe('same-origin')
    expect((postInit?.headers as Record<string, string>)['X-CSRF-TOKEN']).toBe('csrf-secret-1')
  })

  it('parses ProblemDetail responses and notifies unauthorized listener on 401', async () => {
    const onUnauthorized = vi.fn()
    setUnauthorizedListener(onUnauthorized)

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse(
        401,
        { title: 'Unauthorized', status: 401, detail: 'Authentication is required.' },
        'application/problem+json',
      ),
    )

    await expect(apiRequest('/api/dashboard')).rejects.toMatchObject({
      status: 401,
      message: 'Authentication is required.',
    } satisfies Partial<ApiError>)
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })
})

describe('Spring Boot AuthPages & Password Recovery', () => {
  afterEach(() => {
    invalidateCsrfToken()
    vi.restoreAllMocks()
  })

  it('renders Login without any Supabase configuration warning and authenticates against /api/auth/login', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      if (url === '/api/auth/session') return jsonResponse(401, { detail: 'Unauthenticated' })
      if (url === '/api/auth/csrf') {
        return jsonResponse(200, {
          token: 'csrf-login',
          headerName: 'X-CSRF-TOKEN',
          parameterName: '_csrf',
        })
      }
      if (url === '/api/auth/login' && init?.method === 'POST') {
        return jsonResponse(200, {
          id: '42',
          displayName: 'Arya Kareem',
          admin: false,
          leader: false,
        })
      }
      return jsonResponse(404)
    })

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/dashboard" element={<div>Student Dashboard Loaded</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    )

    expect(screen.queryByText(/supabase/i)).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Email'), 'arya@ukh.edu.krd')
    await userEvent.type(screen.getByLabelText('Password'), 'secure-password-123')
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByText('Student Dashboard Loaded')).toBeInTheDocument()
  })

  it('registers, auto-signs in, and navigates to /account/edit (US-01 AC1)', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url === '/api/auth/session') return jsonResponse(401)
      if (url === '/api/auth/csrf') {
        return jsonResponse(200, {
          token: 'csrf-reg',
          headerName: 'X-CSRF-TOKEN',
          parameterName: '_csrf',
        })
      }
      if (url === '/api/auth/register') return new Response(null, { status: 201 })
      if (url === '/api/auth/login') {
        return jsonResponse(200, { id: '55', displayName: 'Dara Student', admin: false, leader: false })
      }
      return jsonResponse(404)
    })

    render(
      <MemoryRouter initialEntries={['/register']}>
        <AuthProvider>
          <Routes>
            <Route path="/register" element={<Register />} />
            <Route path="/account/edit" element={<div>Edit Profile Destination</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    )

    await userEvent.type(screen.getByLabelText('Display name'), 'Dara Student')
    await userEvent.type(screen.getByLabelText('Email'), 'dara@ukh.edu.krd')
    await userEvent.type(screen.getByLabelText(/Password/i), 'secure-password-123')
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByText('Edit Profile Destination')).toBeInTheDocument()
  })

  it('handles password recovery request and single-use fragment token reset', async () => {
    const validToken = 'A'.repeat(43)
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url === '/api/auth/session') return jsonResponse(401)
      if (url === '/api/auth/csrf') {
        return jsonResponse(200, { token: 'csrf-rec', headerName: 'X-CSRF-TOKEN', parameterName: '_csrf' })
      }
      if (url === '/api/auth/recovery') return new Response(null, { status: 202 })
      if (url === '/api/auth/reset') return new Response(null, { status: 204 })
      return jsonResponse(404)
    })

    const { unmount } = render(
      <MemoryRouter initialEntries={['/forgot-password']}>
        <AuthProvider>
          <ForgotPassword />
        </AuthProvider>
      </MemoryRouter>,
    )

    await userEvent.type(screen.getByLabelText('Email'), 'arya@ukh.edu.krd')
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(await screen.findByText(/reset link has been sent/i)).toBeInTheDocument()
    unmount()

    // Missing token shows expired view
    const { unmount: unmountExpired } = render(
      <MemoryRouter initialEntries={['/update-password']}>
        <AuthProvider>
          <UpdatePassword />
        </AuthProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: 'Link expired' })).toBeInTheDocument()
    unmountExpired()

    // Valid 43-char base64url token submits reset and navigates to /login
    render(
      <MemoryRouter initialEntries={[`/update-password#token=${validToken}`]}>
        <AuthProvider>
          <Routes>
            <Route path="/update-password" element={<UpdatePassword />} />
            <Route path="/login" element={<Login />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    )

    await userEvent.type(screen.getByLabelText(/New password/i), 'updated-password-456')
    await userEvent.click(screen.getByRole('button', { name: 'Update password' }))
    expect(await screen.findByText(/Your password has been updated/i)).toBeInTheDocument()
  })

  it('preserves local session state and rethrows when server logout fails with 500', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/api/auth/session')) {
        return jsonResponse(200, { id: '42', displayName: 'Sara Ali', admin: false, leader: false })
      }
      if (url.endsWith('/api/auth/csrf')) {
        return jsonResponse(200, { headerName: 'X-CSRF-TOKEN', token: 'csrf-tok' })
      }
      if (url.endsWith('/api/auth/logout')) {
        return jsonResponse(500, { detail: 'Server error' })
      }
      return jsonResponse(404, {})
    })
    vi.stubGlobal('fetch', fetchMock)

    function LogoutProbe() {
      const { user, logout } = useAuth()
      const [errText, setErrText] = useState('')
      return (
        <div>
          <span data-testid="probe-user">{user ? user.displayName : 'anon'}</span>
          <button
            type="button"
            onClick={() => logout().catch(() => setErrText('logout-failed'))}
          >
            Trigger logout
          </button>
          {errText && <span>{errText}</span>}
        </div>
      )
    }

    render(
      <MemoryRouter>
        <AuthProvider>
          <LogoutProbe />
        </AuthProvider>
      </MemoryRouter>,
    )

    expect(await screen.findByText('Sara Ali')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Trigger logout' }))
    expect(await screen.findByText('logout-failed')).toBeInTheDocument()
    expect(screen.getByTestId('probe-user')).toHaveTextContent('Sara Ali')
  })
})

describe('US-13 & US-14 AdminDashboard governance and moderation', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('denies non-admin users and allows admins to moderate announcements and manage leaders', async () => {
    const baseAuth = {
      user: { id: '1', displayName: 'Admin User' },
      loading: false,
      isLeader: false,
      isAdmin: false,
      refreshSession: async () => {},
      login: async () => ({ id: '1', displayName: 'Admin User' }),
      register: async () => ({ id: '1', displayName: 'Admin User' }),
      logout: async () => {},
      requestPasswordRecovery: async () => {},
      resetPassword: async () => {},
    }

    const { unmount } = render(
      <MemoryRouter>
        <AuthContext.Provider value={baseAuth}>
          <AdminDashboard />
        </AuthContext.Provider>
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: /Access denied/i })).toBeInTheDocument()
    unmount()

    vi.spyOn(adminLib, 'fetchAdminCounts').mockResolvedValue({
      total_students: 12,
      active_clubs: 4,
      archived_clubs: 1,
      scheduled_study_groups: 3,
      total_announcements: 2,
    })
    vi.spyOn(adminLib, 'fetchAdminClubs').mockResolvedValue([
      {
        id: '1',
        name: 'UKH Movie Club',
        category: 'Movie',
        short_description: 'Film screenings',
        description: 'Weekly student cinema nights.',
        archived_at: null,
        member_count: 5,
        is_member: false,
        is_leader: false,
      },
    ])
    vi.spyOn(adminLib, 'fetchAdminStudents').mockResolvedValue([
      { id: '2', display_name: 'Sina Student' },
    ])
    vi.spyOn(adminLib, 'fetchAdminAnnouncements').mockResolvedValue(Array.from({ length: 11 }, (_, i) => ({
        id: String(i),
        club_id: '1',
        club_name: 'UKH Movie Club',
        title: `Off-topic Link ${i}`,
        body: 'Spam body',
        created_at: '2026-12-06T12:00:00+03:00',
        updated_at: '2026-12-06T12:00:00+03:00',
        author_id: '2',
        author_name: 'Sina Student',
        profiles: { display_name: 'Sina Student' },
    })))
    vi.spyOn(adminLib, 'fetchAdminStudyGroups').mockResolvedValue([])
    vi.spyOn(adminLib, 'fetchModerationLog').mockResolvedValue([])
    vi.spyOn(clubsLib, 'fetchLeaders').mockResolvedValue([])
    const hideSpy = vi.spyOn(adminLib, 'adminHideAnnouncement').mockResolvedValue()

    render(
      <MemoryRouter>
        <AuthContext.Provider value={{ ...baseAuth, isAdmin: true }}>
          <AdminDashboard />
        </AuthContext.Provider>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Administrator Console' })).toBeInTheDocument()
    expect(screen.getByText('12')).toBeInTheDocument()

    await userEvent.type(
      screen.getByLabelText(/Moderation Reason/i),
      'Violates campus announcement guidelines',
    )
    expect(screen.queryByText('Off-topic Link 10')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Show more announcements' }))
    const last = screen.getByText('Off-topic Link 10').closest('li')!
    await userEvent.click(within(last).getByRole('button', { name: 'Hide' }))

    await waitFor(() => {
      expect(hideSpy).toHaveBeenCalledWith('10', 'Violates campus announcement guidelines')
    })
  })
})
