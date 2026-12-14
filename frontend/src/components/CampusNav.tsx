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

function userInitials(name?: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return ''
}

export default function CampusNav() {
  const { user, isLeader, isAdmin, logout: signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [error, setError] = useState(false)
  const header = useRef<HTMLElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const initials = userInitials(user?.displayName)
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
      <div className="glass-nav flex h-[54px] items-center justify-between gap-2 rounded-[20px] px-2 sm:px-3">
        <CampusBrand />

        <nav aria-label="Campus" className="hidden h-full items-center gap-1 lg:flex">
          {primary.map(([path, label]) => (
            <NavLink
              key={path}
              to={path}
              className="relative inline-flex h-full items-center px-3.5 text-[13.5px] font-medium tracking-[-0.01em] text-white/62 transition-colors duration-150 hover:text-white aria-[current=page]:font-semibold aria-[current=page]:text-white after:pointer-events-none after:absolute after:inset-x-3 after:bottom-0 after:h-[2px] after:rounded-t-full after:bg-white after:opacity-0 after:transition-opacity after:duration-150 aria-[current=page]:after:opacity-100 aria-[current=page]:after:shadow-[0_0_10px_rgba(255,255,255,0.65)]"
            >
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Quick search"
            className="inline-flex h-10 min-w-[40px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/[0.11] bg-white/[0.055] text-[12.5px] font-medium text-white/75 transition hover:border-white/22 hover:bg-white/[0.1] hover:text-white sm:h-9 sm:w-auto sm:px-3"
          >
            <Search size={14} className="shrink-0 text-white/65" />
            <span className="hidden text-white/65 sm:inline">Search…</span>
            <kbd className="hidden rounded-md border border-white/[0.14] bg-white/[0.07] px-1.5 py-0.5 font-mono text-[10px] font-medium text-white/70 lg:inline">
              Ctrl K
            </kbd>
          </button>

          <span aria-hidden="true" className="mx-0.5 hidden h-5 w-px bg-white/12 sm:block" />

          <NotificationsBell />

          <Link
            to="/account"
            aria-label="Account"
            title={user?.displayName || 'Account'}
            className="inline-flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-xl border border-white/[0.16] bg-white/[0.1] font-mono text-[11px] font-semibold tracking-tight text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition hover:border-white/30 hover:bg-white/[0.18]"
          >
            {initials ? initials : <UserRound size={15} />}
          </Link>

          <button
            ref={trigger}
            className={`inline-flex h-10 w-10 sm:h-9 sm:w-9 cursor-pointer items-center justify-center rounded-xl transition ${
              open
                ? 'bg-white/[0.16] text-white ring-1 ring-white/20'
                : 'text-white/75 hover:bg-white/[0.1] hover:text-white'
            }`}
            aria-label="Campus menu"
            aria-expanded={open}
            aria-controls="campus-menu"
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={17} /> : <Menu size={17} />}
          </button>
        </div>
      </div>

      <nav
        id="campus-menu"
        hidden={!open}
        aria-label="More campus links"
        className="glass-dark-card absolute right-0 top-full mt-2 max-h-[75dvh] w-64 overflow-auto rounded-2xl p-1.5 text-sm shadow-2xl"
      >
        {user?.displayName && (
          <div className="mb-1 border-b border-white/10 px-3 py-2.5">
            <p className="truncate text-xs font-semibold text-white">{user.displayName}</p>
            <p className="mt-0.5 text-[11px] text-white/55">UKH Student Portal</p>
          </div>
        )}
        {[...primary, ...links].map(([path, label], i) => (
          <NavLink
            key={path}
            to={path}
            className={
              'block rounded-xl px-3.5 py-2.5 text-[13px] font-medium text-white/80 transition hover:bg-white/[0.09] hover:text-white aria-[current=page]:bg-white/[0.15] aria-[current=page]:font-semibold aria-[current=page]:text-white ' +
              (i < primary.length ? 'lg:hidden' : '')
            }
          >
            {label}
          </NavLink>
        ))}
        <div className="my-1 border-t border-white/10" />
        <button
          onClick={logout}
          className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2.5 text-[13px] font-medium text-white/75 transition hover:bg-red-500/15 hover:text-red-200"
        >
          <LogOut size={15} />
          Sign out
        </button>
        {error && (
          <p role="alert" className="p-3 text-xs text-red-200">
            Could not sign out. Please try again.
          </p>
        )}
      </nav>
      <QuickSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />

      {/* Mobile & tablet-portrait bottom navigation bar — hidden once desktop nav appears at lg (1024px) or on very short landscape/keyboard viewports (<= 460px height) */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed inset-x-3 bottom-2.5 z-30 lg:hidden [@media(max-height:460px)]:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="glass-dark-card mx-auto grid max-w-lg grid-cols-5 items-center rounded-2xl p-1 text-white">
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
              className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[10px] font-semibold text-white/70 transition hover:bg-white/10 hover:text-white aria-[current=page]:bg-white/[0.16] aria-[current=page]:text-white aria-[current=page]:ring-1 aria-[current=page]:ring-white/18"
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
