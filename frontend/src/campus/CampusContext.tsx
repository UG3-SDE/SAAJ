import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useLocation } from 'react-router-dom'
import type { AuthPanelMode, CampusViewpoint } from './types'

interface CampusContextValue {
  viewpoint: CampusViewpoint
  landingViewpoint: Exclude<CampusViewpoint, 'entrance'>
  setLandingViewpoint: (v: Exclude<CampusViewpoint, 'entrance'>) => void
  authMode: AuthPanelMode
  isAuthRoute: boolean
  isAboutRoute: boolean
  isFlying: boolean
  setIsFlying: (v: boolean) => void
  authPanelReady: boolean
  notifyApproach: (target: CampusViewpoint) => void
  registerHurryHandler: (fn: (() => void) | null) => void
  hurryToAuth: () => void
  reducedMotion: boolean
}

const CampusContext = createContext<CampusContextValue | null>(null)

function getAuthModeFromPath(pathname: string): AuthPanelMode {
  if (pathname === '/login') return 'login'
  if (pathname === '/register') return 'register'
  if (pathname === '/forgot-password') return 'forgot'
  if (pathname === '/update-password') return 'update'
  return 'none'
}

export function CampusProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const authMode = getAuthModeFromPath(pathname)
  const isAuthRoute = authMode !== 'none'
  const isAboutRoute = pathname === '/about'

  const [landingViewpoint, setLandingViewpoint] =
    useState<Exclude<CampusViewpoint, 'entrance'>>('aerial')
  const [isFlying, setIsFlying] = useState(false)
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })

  // Direct load on /login or /register reveals the panel immediately;
  // navigating from Landing -> Auth reveals it smoothly as the camera decelerates at the entrance.
  const [authPanelReady, setAuthPanelReady] = useState<boolean>(isAuthRoute)
  const [prevWasAuth, setPrevWasAuth] = useState<boolean>(isAuthRoute)
  const hurryRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReducedMotion(mq.matches)
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])

  useEffect(() => {
    if (isAuthRoute && !prevWasAuth) {
      setPrevWasAuth(true)
      if (reducedMotion) {
        setAuthPanelReady(true)
        return
      }
      setAuthPanelReady(false)
      // Failsafe timer guarantees the authentication panel never stays hidden if WebGL or rAF stalls
      const safetyTimer = window.setTimeout(() => setAuthPanelReady(true), 1850)
      return () => window.clearTimeout(safetyTimer)
    }
    if (!isAuthRoute && prevWasAuth) {
      setPrevWasAuth(false)
      setAuthPanelReady(false)
      return
    }
    if (isAuthRoute && prevWasAuth) {
      // Switching Login <-> Sign Up <-> Forgot Password: keep panel visible without replaying flight
      setAuthPanelReady(true)
    }
  }, [isAuthRoute, prevWasAuth, reducedMotion])

  const notifyApproach = useCallback((target: CampusViewpoint) => {
    if (target === 'entrance') {
      setAuthPanelReady(true)
    }
  }, [])

  const registerHurryHandler = useCallback((fn: (() => void) | null) => {
    hurryRef.current = fn
  }, [])

  const hurryToAuth = useCallback(() => {
    hurryRef.current?.()
    setAuthPanelReady(true)
  }, [])

  const viewpoint: CampusViewpoint = isAuthRoute
    ? 'entrance'
    : isAboutRoute
      ? 'east-wing'
      : landingViewpoint

  const value = useMemo<CampusContextValue>(
    () => ({
      viewpoint,
      landingViewpoint,
      setLandingViewpoint,
      authMode,
      isAuthRoute,
      isAboutRoute,
      isFlying,
      setIsFlying,
      authPanelReady,
      notifyApproach,
      registerHurryHandler,
      hurryToAuth,
      reducedMotion,
    }),
    [
      viewpoint,
      landingViewpoint,
      authMode,
      isAuthRoute,
      isAboutRoute,
      isFlying,
      authPanelReady,
      notifyApproach,
      registerHurryHandler,
      hurryToAuth,
      reducedMotion,
    ],
  )

  return <CampusContext.Provider value={value}>{children}</CampusContext.Provider>
}

export function useCampus() {
  return useContext(CampusContext)
}
