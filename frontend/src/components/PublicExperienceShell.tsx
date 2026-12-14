import CampusBrand from './CampusBrand'
import { useEffect } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { CampusProvider, useCampus } from '../campus/CampusContext'
import CampusCanvas from '../campus/CampusCanvas'
import { useAuth } from '../lib/auth'

function ShellChrome() {
  const { user } = useAuth()
  const campus = useCampus()
  const navigate = useNavigate()

  const isAuthRoute = campus?.isAuthRoute ?? false
  const isAboutRoute = campus?.isAboutRoute ?? false
  const reducedMotion = campus?.reducedMotion ?? false

  // Escape key smoothly reverses the camera flight back to the aerial landing view
  useEffect(() => {
    if (!isAuthRoute && !isAboutRoute) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        navigate('/')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isAuthRoute, isAboutRoute, navigate])

  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden text-white">
      {/* Unified Photorealistic UKH Campus Environment */}
      <CampusCanvas />

      {/* Minimal Floating Frosted-Glass Navigation (animate directly on .glass-nav to avoid backdrop-root flicker) */}
      <header
        className="fixed inset-x-0 top-0 z-30 px-3 pt-3 sm:px-6 sm:pt-5"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
      >
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transformTemplate={({ y }) =>
            `translate3d(0, ${typeof y === 'number' ? `${y}px` : y ?? '0px'}, 0)`
          }
          transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
          className="glass-nav mx-auto flex h-13.5 max-w-6xl items-center justify-between gap-2 rounded-full px-2.5 sm:px-4"
        >
          <CampusBrand />

          <nav aria-label="Primary Navigation" className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <NavLink
              to="/about"
              className={({ isActive }) =>
                `text-spatial rounded-full px-2.5 py-1.5 text-xs font-medium transition-all duration-200 sm:px-3.5 sm:text-[13px] ${
                  isActive
                    ? 'bg-white/22 text-white ring-1 ring-white/25'
                    : 'text-white/85 hover:bg-white/12 hover:text-white'
                }`
              }
            >
              About
            </NavLink>

            {user ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-950 shadow-[0_6px_18px_-4px_rgba(255,255,255,0.35)] transition-all duration-200 hover:bg-white/95 active:scale-[0.98] sm:px-4 sm:text-[13px]"
              >
                Dashboard
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <NavLink
                  to="/login"
                  className={({ isActive }) =>
                    `text-spatial rounded-full px-2.5 py-1.5 text-xs font-medium transition-all duration-200 sm:px-3.5 sm:text-[13px] ${
                      isActive
                        ? 'bg-white/24 text-white ring-1 ring-white/35'
                        : 'text-white/90 hover:bg-white/12 hover:text-white'
                    }`
                  }
                >
                  Log in
                </NavLink>
                <NavLink
                  to="/register"
                  className={({ isActive }) =>
                    `rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-[0_6px_18px_-4px_rgba(255,255,255,0.3)] transition-all duration-200 active:scale-[0.98] sm:px-4 sm:text-[13px] ${
                      isActive
                        ? 'bg-white text-slate-950 ring-2 ring-white/45'
                        : 'bg-white/95 text-slate-950 hover:bg-white'
                    }`
                  }
                >
                  Sign up
                </NavLink>
              </>
            )}
          </nav>
        </motion.div>
      </header>

      {/* Overlay Content Stage */}
      <main
        id="main"
        className="relative z-20 flex min-h-dvh w-full flex-col px-4 pt-21 pb-5 sm:px-6 sm:pb-6"
      >
        <Outlet />
      </main>
    </div>
  )
}

export default function PublicExperienceShell() {
  const { user, loading } = useAuth()
  const { pathname } = useLocation()
  if (pathname === '/') {
    if (loading) return <main aria-busy="true" className="min-h-dvh bg-navy-950" />
    if (user) return <Navigate to="/dashboard" replace />
  }
  return (
    <CampusProvider>
      <ShellChrome />
    </CampusProvider>
  )
}
