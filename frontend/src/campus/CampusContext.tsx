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

  // Keep the auth panel ready immediately so clicking Log in / Sign up opens smoothly
  // over the steady overhead UKH campus view without a multi-photo slideshow delay.
  const [authPanelReady, setAuthPanelReady] = useState<boolean>(true)
  const hurryRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReducedMotion(mq.matches)
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])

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

  // Keep the single overhead UKH campus perspective steady across all public routes;
  // CampusCanvas smoothly softens depth-of-field behind auth & about surfaces.
  const viewpoint: CampusViewpoint = landingViewpoint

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
