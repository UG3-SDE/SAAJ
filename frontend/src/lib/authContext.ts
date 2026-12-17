import { createContext, useContext } from 'react'

export interface SessionUser {
  id: string
  displayName: string
}

export interface AuthState {
  user: SessionUser | null
  loading: boolean
  isLeader: boolean
  isAdmin: boolean
  refreshSession: () => Promise<void>
  login: (email: string, password: string) => Promise<SessionUser>
  register: (flowId: string, displayName: string, password: string) => Promise<SessionUser>
  activate: (flowId: string, password: string) => Promise<SessionUser>
  logout: () => Promise<void>
  requestPasswordRecovery: (email: string) => Promise<void>
  resetPassword: (token: string, password: string) => Promise<void>
}

const noopAsync = async (): Promise<never> => {
  throw new Error('AuthProvider is not mounted.')
}

export const AuthContext = createContext<AuthState>({
  user: null,
  loading: true,
  isLeader: false,
  isAdmin: false,
  refreshSession: async () => {},
  login: noopAsync,
  register: noopAsync,
  activate: noopAsync,
  logout: async () => {},
  requestPasswordRecovery: async () => {},
  resetPassword: async () => {},
})

export const useAuth = () => useContext(AuthContext)
