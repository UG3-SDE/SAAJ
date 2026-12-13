import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  CalendarClock,
  CalendarDays,
  Home,
  Landmark,
  LogOut,
  Menu,
  Search,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../lib/auth'
import CampusBrand from './CampusBrand'
import NotificationsBell from './NotificationsBell'
import QuickSearchModal from './QuickSearchModal'

export default function CampusNav() {
  const { isLeader, isAdmin, logout: signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [error, setError] = useState(false)
  const header = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    setOpen(false)
  }, [location])
  useEffect(() => {
    function onShortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(false)
        setSearchOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onShortcut)
    return () => window.removeEventListener('keydown', onShortcut)
  }, [])
  useEffect(() => {
    if (!open) return
    function outside(e: Event) {
      if (!header.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])
  async function logout() {
    try {
      await signOut()
      navigate('/', { replace: true })
    } catch {
      setError(true)
    }
  }
  const primary = [
    ['/dashboard', 'Dashboard'],
    ['/calendar', 'Calendar'],
    ['/schedules', 'Timetable'],
    ['/clubs', 'Clubs'],
    ['/study-groups', 'Study groups'],
  ]
  const links = [
    ['/my-clubs', 'My clubs'],
    ['/my-study-groups', 'My study groups'],
  ]
  if (isLeader) links.push(['/leader', 'Club management'])
  if (isAdmin) links.push(['/admin', 'Administration'])
  links.push(['/account', 'Account'], ['/about', 'About UKHConnect'])

  return (
    <header
      ref={header}
      className="relative z-20 text-white"
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          setOpen(false)
          trigger.current?.focus()
        }
      }}
    >
      <div className="glass-nav flex h-14 items-center justify-between gap-1 rounded-full px-1.5 sm:px-4">
        <CampusBrand />
        <nav aria-label="Campus" className="hidden gap-1 lg:flex">
          {primary.map(([path, label]) => (
            <NavLink
              key={path}
              to={path}
              className="rounded-full px-4 py-2 text-sm font-medium hover:bg-white/15 aria-[current=page]:bg-white/25"
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Quick search"
            className="inline-flex h-11 min-w-[44px] cursor-pointer items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 text-xs font-medium text-white transition hover:bg-white/20 sm:h-10 sm:w-auto sm:px-3.5"
          >
            <Search size={16} />
            <span className="hidden sm:inline text-white/80">Search…</span>
            <kbd className="hidden rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-white/90 lg:inline">
              Ctrl K
            </kbd>
          </button>
          <NotificationsBell />
          <Link
            to="/account"
            aria-label="Account"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-navy-950"
          >
            <UserRound size={18} />
          </Link>
          <button
            ref={trigger}
            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full hover:bg-white/20"
            aria-label="Campus menu"
            aria-expanded={open}
            aria-controls="campus-menu"
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
      </div>
      <nav
        id="campus-menu"
        hidden={!open}
        aria-label="More campus links"
        className="absolute right-0 top-full mt-2 max-h-[75dvh] w-64 overflow-auto rounded-3xl border border-white/30 bg-navy-950/95 p-2 text-sm shadow-xl"
      >
        {[...primary, ...links].map(([path, label], i) => (
          <NavLink
            key={path}
            to={path}
            className={
              'block rounded-xl px-4 py-3 hover:bg-white/15 aria-[current=page]:bg-white/20 ' +
              (i < primary.length ? 'lg:hidden' : '')
            }
          >
            {label}
          </NavLink>
        ))}
        <button
          onClick={logout}
          className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-4 py-3 hover:bg-white/15"
        >
          <LogOut size={16} />
          Sign out
        </button>
        {error && (
          <p role="alert" className="p-3">
            Could not sign out. Please try again.
          </p>
        )}
      </nav>
      <QuickSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />

      {/* Mobile bottom navigation bar — hidden on very short landscape/keyboard viewports (<= 460px height) so forms remain unobstructed */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed inset-x-3 bottom-2.5 z-30 md:hidden [@media(max-height:460px)]:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="glass-dark-card grid grid-cols-5 items-center rounded-2xl p-1 text-white">
          {[
            { to: '/dashboard', label: 'Home', Icon: Home },
            { to: '/calendar', label: 'Calendar', Icon: CalendarDays },
            { to: '/schedules', label: 'Timetable', Icon: CalendarClock },
            { to: '/clubs', label: 'Clubs', Icon: Landmark },
            { to: '/study-groups', label: 'Groups', Icon: Users },
          ].map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[10px] font-semibold text-white/80 transition hover:bg-white/15 hover:text-white aria-[current=page]:bg-white/25 aria-[current=page]:text-white"
            >
              <Icon size={17} aria-hidden="true" />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </header>
  )
}
