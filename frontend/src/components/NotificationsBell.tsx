import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, CalendarDays, CheckCheck, Megaphone } from 'lucide-react'
import ModalPortal from './ModalPortal'
import { useAuth } from '../lib/auth'
import { fetchStudentDashboard } from '../lib/studyGroups'
import { formatBaghdad } from '../lib/time'

interface NotificationItem {
  id: string
  kind: 'announcement' | 'study-group'
  title: string
  subtitle: string
  timestamp: string
  to: string
}

const SEEN_STORAGE_PREFIX = 'ukh.notifications.seen.v1.'

function loadSeenIds(userId: string): Set<string> {
  if (!userId) return new Set()
  try {
    const raw = window.localStorage.getItem(`${SEEN_STORAGE_PREFIX}${userId}`)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set()
  } catch {
    return new Set()
  }
}

function saveSeenIds(userId: string, ids: Set<string>): void {
  if (!userId) return
  try {
    // Keep at most 100 most recent IDs
    const arr = [...ids].slice(-100)
    window.localStorage.setItem(`${SEEN_STORAGE_PREFIX}${userId}`, JSON.stringify(arr))
  } catch {
    // Ignore storage errors
  }
}

export default function NotificationsBell() {
  const { user } = useAuth()
  const userId = user?.id ?? ''

  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<NotificationItem[]>([])
  const [seenIds, setSeenIds] = useState<Set<string>>(() => loadSeenIds(userId))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [panelStyle, setPanelStyle] = useState<{ top?: number; right?: number }>({})
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const genRef = useRef(0)
  const abortRef = useRef<AbortController | null>(null)

  // Reset seen state & cancel in-flight requests immediately on account switch
  useEffect(() => {
    genRef.current += 1
    abortRef.current?.abort()
    abortRef.current = null
    setSeenIds(loadSeenIds(userId))
    setItems([])
    setError('')
    setLoading(false)
  }, [userId])

  const loadNotifications = useCallback(async () => {
    if (!userId) return
    genRef.current += 1
    const gen = genRef.current
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setLoading(true)
    setError('')
    try {
      const overview = await fetchStudentDashboard(8, controller.signal)
      if (controller.signal.aborted || gen !== genRef.current) return
      const list: NotificationItem[] = []

      for (const ann of overview.announcements) {
        list.push({
          id: `ann-${ann.id}`,
          kind: 'announcement',
          title: ann.title,
          subtitle: `${ann.club_name} · ${formatBaghdad(ann.created_at)}`,
          timestamp: ann.created_at,
          to: `/clubs/${ann.club_id}`,
        })
      }

      const now = Date.now()
      for (const g of overview.upcomingGroups) {
        if ((g.is_member || g.is_organizer) && g.status === 'scheduled' && Date.parse(g.meeting_at) > now) {
          list.push({
            id: `grp-${g.id}-${g.member_count}`,
            kind: 'study-group',
            title: g.title,
            subtitle: `${g.member_count}/${g.capacity} seats · ${formatBaghdad(g.meeting_at)}`,
            timestamp: g.meeting_at,
            to: `/study-groups/${g.id}`,
          })
        }
      }

      list.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
      if (!controller.signal.aborted && gen === genRef.current) {
        setItems(list.slice(0, 12))
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      if (!controller.signal.aborted && gen === genRef.current) {
        setError('Could not load notifications right now.')
      }
    } finally {
      if (!controller.signal.aborted && gen === genRef.current) {
        setLoading(false)
      }
    }
  }, [userId])

  useEffect(() => {
    loadNotifications()
    return () => {
      abortRef.current?.abort()
    }
  }, [loadNotifications])

  // Anchor portaled popover relative to trigger on sm+ viewports and keep viewport-bound on mobile
  useEffect(() => {
    if (!open) return
    function updatePosition() {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect || window.innerWidth < 640) {
        setPanelStyle({ top: rect ? Math.round(rect.bottom + 8) : 72 })
        return
      }
      setPanelStyle({
        top: Math.round(rect.bottom + 8),
        right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      })
    }
    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open])

  // Close popover on outside click or Escape
  useEffect(() => {
    if (!open) return
    function onOutside(e: Event) {
      const target = e.target as Node
      if (!containerRef.current?.contains(target) && !panelRef.current?.contains(target)) {
        setOpen(false)
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onOutside)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onOutside)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const unreadCount = items.filter((item) => !seenIds.has(item.id)).length

  function markAllRead() {
    const next = new Set(seenIds)
    for (const item of items) next.add(item.id)
    setSeenIds(next)
    saveSeenIds(userId, next)
  }

  function markOneRead(id: string) {
    if (!seenIds.has(id)) {
      const next = new Set(seenIds)
      next.add(id)
      setSeenIds(next)
      saveSeenIds(userId, next)
    }
    setOpen(false)
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          const next = !open
          setOpen(next)
          if (next) loadNotifications()
        }}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-expanded={open}
        className={`relative inline-flex h-10 w-10 sm:h-9 sm:w-9 cursor-pointer items-center justify-center rounded-xl transition ${
          open
            ? 'bg-white/[0.16] text-white ring-1 ring-white/20'
            : 'text-white/75 hover:bg-white/[0.1] hover:text-white'
        }`}
      >
        <Bell size={16} />
        {unreadCount > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-500 px-1 font-mono text-[9.5px] font-bold text-white ring-2 ring-navy-950">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <ModalPortal open={open}>
        <div
          ref={panelRef}
          role="region"
          aria-label="Campus notifications"
          style={{
            top: panelStyle.top ?? 72,
            ...(panelStyle.right !== undefined ? { right: panelStyle.right } : {}),
          }}
          className="glass-modal-light fixed inset-x-3 z-50 max-h-[75dvh] overflow-y-auto rounded-3xl text-slate-900 sm:inset-x-auto sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-3">
            <h2 className="text-sm font-bold text-navy-900">Notifications</h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
              >
                <CheckCheck size={14} />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto">
            {loading && items.length === 0 ? (
              <p className="p-5 text-center text-xs text-slate-500">Loading updates…</p>
            ) : error ? (
              <div className="p-4 text-center text-xs text-red-700">
                <p>{error}</p>
                <button
                  type="button"
                  onClick={loadNotifications}
                  className="mt-2 cursor-pointer font-semibold underline"
                >
                  Try again
                </button>
              </div>
            ) : items.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-sm font-semibold text-navy-900">You’re all caught up</p>
                <p className="mt-1 text-xs text-slate-500">
                  Club announcements and upcoming study group updates will appear here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {items.map((item) => {
                  const unread = !seenIds.has(item.id)
                  return (
                    <li key={item.id}>
                      <Link
                        to={item.to}
                        onClick={() => markOneRead(item.id)}
                        className={`flex items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 ${
                          unread ? 'bg-brand-50/40' : ''
                        }`}
                      >
                        <span
                          className={`mt-0.5 rounded-xl p-2 ${
                            item.kind === 'announcement'
                              ? 'bg-indigo-100 text-indigo-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {item.kind === 'announcement' ? (
                            <Megaphone size={14} />
                          ) : (
                            <CalendarDays size={14} />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-xs font-bold text-navy-950">{item.title}</p>
                            {unread && (
                              <span
                                aria-label="Unread"
                                className="h-2 w-2 shrink-0 rounded-full bg-brand-600"
                              />
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-slate-500">
                            {item.subtitle}
                          </p>
                        </div>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
          <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2 text-[11px] text-slate-500">
            Activity feed · read status is saved on this browser only (not real-time push).
          </div>
        </div>
      </ModalPortal>
    </div>
  )
}
