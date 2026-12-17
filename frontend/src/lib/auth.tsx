import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ApiError, apiRequest, invalidateCsrfToken, setUnauthorizedListener } from './api'
import { AuthContext, type SessionUser } from './authContext'

export { useAuth, type SessionUser } from './authContext'

interface SessionPayload {
  id: string
  displayName: string
  admin: boolean
  leader: boolean
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [isLeader, setIsLeader] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const authGenRef = useRef(0)

  const applySession = useCallback((payload: SessionPayload | null) => {
    if (!payload) {
      setUser(null)
      setIsLeader(false)
      setIsAdmin(false)
      return
    }
    setUser({ id: payload.id, displayName: payload.displayName })
    setIsLeader(Boolean(payload.leader))
    setIsAdmin(Boolean(payload.admin))
  }, [])

  const refreshSession = useCallback(async (signal?: AbortSignal) => {
    const gen = ++authGenRef.current
    try {
      const payload = await apiRequest<SessionPayload>('/api/auth/session', {
        method: 'GET',
        signal,
        suppressUnauthorizedEvent: true,
      })
      if (signal?.aborted || gen !== authGenRef.current) return
      applySession(payload)
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return
      }
      if (signal?.aborted || gen !== authGenRef.current) return
      if (err instanceof ApiError && err.status === 401) {
        applySession(null)
        return
      }
      applySession(null)
    }
  }, [applySession])

  useEffect(() => {
    const controller = new AbortController()
    refreshSession(controller.signal).finally(() => {
      if (!controller.signal.aborted) {
        setLoading(false)
      }
    })
    return () => controller.abort()
  }, [refreshSession])

  useEffect(() => {
    setUnauthorizedListener(() => {
      authGenRef.current += 1
      invalidateCsrfToken()
      applySession(null)
    })
    return () => setUnauthorizedListener(null)
  }, [applySession])

  // Login and both verification completions rotate the session and CSRF token.
  const authenticate = useCallback(async (path: string, body: object): Promise<SessionUser> => {
    const gen = ++authGenRef.current
    const payload = await apiRequest<SessionPayload>(path, {
      method: 'POST',
      body,
      suppressUnauthorizedEvent: true,
    })
    invalidateCsrfToken()
    if (gen === authGenRef.current) applySession(payload)
    return { id: payload.id, displayName: payload.displayName }
  }, [applySession])

  const login = useCallback(
    (email: string, password: string) => authenticate('/api/auth/login', { email, password }),
    [authenticate],
  )

  // The verified address is held server-side and cannot be substituted in the final form.
  const register = useCallback(
    (flowId: string, displayName: string, password: string) =>
      authenticate('/api/auth/register', { flowId, displayName, password }),
    [authenticate],
  )

  const activate = useCallback(
    (flowId: string, password: string) => authenticate('/api/auth/verification/activate', { flowId, password }),
    [authenticate],
  )

  const logout = useCallback(async (): Promise<void> => {
    try {
      await apiRequest('/api/auth/logout', {
        method: 'POST',
        suppressUnauthorizedEvent: true,
      })
    } catch (err) {
      // Only treat 401 (already logged out on server) as a terminated session.
      // Any other error (5xx / network) keeps local state intact and rethrows so the UI
      // never misleads the user into thinking their server session was terminated.
      if (!(err instanceof ApiError && err.status === 401)) {
        throw err
      }
    }
    authGenRef.current += 1
    invalidateCsrfToken()
    applySession(null)
  }, [applySession])

  const requestPasswordRecovery = useCallback(async (email: string): Promise<void> => {
    await apiRequest('/api/auth/recovery', {
      method: 'POST',
      body: { email },
      suppressUnauthorizedEvent: true,
    })
  }, [])

  const resetPassword = useCallback(async (token: string, password: string): Promise<void> => {
    await apiRequest('/api/auth/reset', {
      method: 'POST',
      body: { token, password },
      suppressUnauthorizedEvent: true,
    })
    authGenRef.current += 1
    invalidateCsrfToken()
    applySession(null)
  }, [applySession])

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isLeader,
        isAdmin,
        refreshSession: () => refreshSession(),
        login,
        register,
        activate,
        logout,
        requestPasswordRecovery,
        resetPassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
