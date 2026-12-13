import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CalendarClock,
  CornerDownLeft,
  DoorOpen,
  Landmark,
  Search,
  Users,
  X,
} from 'lucide-react'
import { listClubs, type Club } from '../lib/clubs'
import ModalPortal, { useModalAccessibility } from './ModalPortal'
import { fetchSchedules, type LectureSession } from '../lib/schedules'
import { searchStudyGroups, type StudyGroup } from '../lib/studyGroups'

interface QuickSearchModalProps {
  open: boolean
  onClose: () => void
}

interface SearchResultItem {
  id: string
  category: 'Quick Jump' | 'Lectures & Rooms' | 'Clubs' | 'Study Groups'
  title: string
  subtitle: string
  to: string
}

const QUICK_JUMPS: readonly SearchResultItem[] = [
  {
    id: 'jump-timetable',
    category: 'Quick Jump',
    title: 'Lecture Timetable',
    subtitle: 'Browse all 10 UKH departments and sections',
    to: '/schedules',
  },
  {
    id: 'jump-free-rooms',
    category: 'Quick Jump',
    title: 'Free Rooms Now',
    subtitle: 'Find empty campus classrooms by day and time',
    to: '/schedules?tab=rooms',
  },
  {
    id: 'jump-my-courses',
    category: 'Quick Jump',
    title: 'My Courses Timetable',
    subtitle: 'View your personalized lectures and pinned sections',
    to: '/schedules?tab=mine',
  },
  {
    id: 'jump-create-group',
    category: 'Quick Jump',
    title: 'Create Study Group',
    subtitle: 'Start a peer study session with classmates',
    to: '/study-groups/create',
  },
  {
    id: 'jump-clubs',
    category: 'Quick Jump',
    title: 'Student Clubs',
    subtitle: 'Discover and join UKH student clubs',
    to: '/clubs',
  },
  {
    id: 'jump-groups',
    category: 'Quick Jump',
    title: 'Study Groups',
    subtitle: 'Browse upcoming course study sessions',
    to: '/study-groups',
  },
]

export default function QuickSearchModal({ open, onClose }: QuickSearchModalProps) {
  const navigate = useNavigate()
  const dialogRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useModalAccessibility({
    open,
    onClose,
    containerRef: dialogRef,
    initialFocusRef: inputRef,
  })

  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)

  const [clubs, setClubs] = useState<Club[]>([])
  const [groups, setGroups] = useState<StudyGroup[]>([])
  const [lectures, setLectures] = useState<LectureSession[]>([])
  const [loadingLectures, setLoadingLectures] = useState(false)
  const [warning, setWarning] = useState('')

  // Reset search state when opening
  useEffect(() => {
    if (open) {
      setQuery('')
      setDebouncedQuery('')
      setLectures([])
      setActiveIndex(0)
      setWarning('')
    }
  }, [open])

  // Debounce live lecture query
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 180)
    return () => window.clearTimeout(timer)
  }, [query])

  // Load active clubs once per modal open; study groups and lectures use bounded server-side queries
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    listClubs(controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) {
          setClubs(list.filter((c) => !c.archived_at))
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (!controller.signal.aborted) {
          setClubs([])
          setWarning('Some results (clubs) could not be loaded.')
        }
      })
    return () => {
      controller.abort()
    }
  }, [open])

  // Live bounded search for lectures & study groups whenever debounced query has >= 2 chars
  useEffect(() => {
    if (!open || debouncedQuery.length < 2) {
      setLectures([])
      setGroups([])
      setWarning('')
      setLoadingLectures(false)
      return
    }
    const controller = new AbortController()
    setLoadingLectures(true)
    Promise.allSettled([
      fetchSchedules({ search: debouncedQuery, size: 8 }, controller.signal),
      searchStudyGroups(debouncedQuery, 8, controller.signal),
    ])
      .then(([lecRes, grpRes]) => {
        if (controller.signal.aborted) return
        const failed: string[] = []
        if (lecRes.status === 'fulfilled') {
          setLectures(lecRes.value.items)
        } else {
          setLectures([])
          failed.push('lectures')
        }
        if (grpRes.status === 'fulfilled') {
          setGroups(grpRes.value.filter((g) => g.status === 'scheduled'))
        } else {
          setGroups([])
          failed.push('study groups')
        }
        if (failed.length > 0) {
          setWarning(`Some results (${failed.join(' and ')}) could not be loaded.`)
        } else {
          setWarning('')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingLectures(false)
      })
    return () => controller.abort()
  }, [open, debouncedQuery])

  const results = useMemo<SearchResultItem[]>(() => {
    const q = query.trim().toLowerCase()
    if (!q) {
      return [...QUICK_JUMPS]
    }

    const items: SearchResultItem[] = []

    // 1. Matching lectures & rooms
    for (const s of lectures.slice(0, 6)) {
      const code = s.moduleCode && s.moduleCode !== 'TBA' ? `${s.moduleCode} · ` : ''
      const time = s.byAppointment
        ? 'By appointment'
        : `${s.day ?? ''} ${s.startTime ?? ''}–${s.endTime ?? ''}`.trim()
      const room = s.room ? ` · Room ${s.room}` : ''
      const params = new URLSearchParams()
      params.set('department', s.departmentCode)
      params.set('level', s.level)
      params.set('major', s.major)
      if (s.moduleCode && s.moduleCode !== 'TBA') {
        params.set('search', s.moduleCode)
      }
      items.push({
        id: `lecture-${s.id}`,
        category: 'Lectures & Rooms',
        title: `${code}${s.moduleName}`,
        subtitle: `${time}${room} · ${s.departmentCode} ${s.level}${s.major ? ` · ${s.major}` : ''}`,
        to: `/schedules?${params.toString()}`,
      })
    }

    // 2. Matching clubs
    for (const c of clubs) {
      if (
        c.name.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
      ) {
        items.push({
          id: `club-${c.id}`,
          category: 'Clubs',
          title: c.name,
          subtitle: `${c.category} · ${c.member_count} ${c.member_count === 1 ? 'member' : 'members'}`,
          to: `/clubs/${c.id}`,
        })
      }
      if (items.filter((i) => i.category === 'Clubs').length >= 4) break
    }

    // 3. Matching study groups
    for (const g of groups) {
      if (
        g.title.toLowerCase().includes(q) ||
        g.topic.toLowerCase().includes(q) ||
        g.location.toLowerCase().includes(q)
      ) {
        items.push({
          id: `group-${g.id}`,
          category: 'Study Groups',
          title: g.title,
          subtitle: `${g.topic} · ${g.location} · ${g.member_count}/${g.capacity} seats`,
          to: `/study-groups/${g.id}`,
        })
      }
      if (items.filter((i) => i.category === 'Study Groups').length >= 4) break
    }

    // 4. Matching quick jumps
    for (const jump of QUICK_JUMPS) {
      if (
        jump.title.toLowerCase().includes(q) ||
        jump.subtitle.toLowerCase().includes(q)
      ) {
        items.push(jump)
      }
    }

    return items
  }, [query, lectures, clubs, groups])

  // Clamp active highlight index whenever results change
  useEffect(() => {
    setActiveIndex(0)
  }, [results.length, query])

  if (!open) return null

  function selectResult(item: SearchResultItem) {
    onClose()
    navigate(item.to)
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (results.length === 0 ? 0 : (prev + 1) % results.length))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) =>
        results.length === 0 ? 0 : (prev - 1 + results.length) % results.length,
      )
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault()
      selectResult(results[activeIndex])
    }
  }

  function categoryIcon(category: SearchResultItem['category']) {
    switch (category) {
      case 'Lectures & Rooms':
        return <CalendarClock size={15} className="shrink-0 text-brand-600" />
      case 'Clubs':
        return <Landmark size={15} className="shrink-0 text-indigo-600" />
      case 'Study Groups':
        return <Users size={15} className="shrink-0 text-emerald-600" />
      default:
        return <DoorOpen size={15} className="shrink-0 text-slate-500" />
    }
  }

  return (
    <ModalPortal open={open}>
      <div
        className="fixed inset-0 z-50 flex items-start justify-center bg-navy-950/65 p-4 pt-12 backdrop-blur-md sm:pt-24"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose()
        }}
        onKeyDown={handleKeyDown}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Quick campus search"
          className="glass-modal-light w-full max-w-xl overflow-hidden rounded-3xl text-slate-900"
        >
          {/* Search input bar */}
          <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-2.5 sm:py-3.5">
            <Search size={18} className="shrink-0 text-slate-400" />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search courses (CSE301), rooms (F14), clubs, or study groups…"
              aria-label="Search campus"
              className="min-h-[44px] w-full bg-transparent text-base text-slate-900 placeholder:text-slate-400 focus:outline-none sm:min-h-0 sm:text-sm"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close quick search"
              className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X size={18} />
            </button>
          </div>

        {warning && (
          <p role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
            {warning}
          </p>
        )}

        {/* Results list */}
        <div className="max-h-[60dvh] overflow-y-auto p-2">
          {loadingLectures && query.trim().length >= 2 && (
            <p className="px-3 py-2 text-xs text-slate-500">Searching UKH timetable…</p>
          )}

          {results.length === 0 && !loadingLectures ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-semibold text-navy-900">No matches found</p>
              <p className="mt-1 text-xs text-slate-500">
                Try a module code like <strong>CSE301</strong>, a room like <strong>F14</strong>, or
                a club name.
              </p>
            </div>
          ) : (
            <ul role="listbox" aria-label="Search results" className="space-y-1">
              {results.map((item, idx) => {
                const active = idx === activeIndex
                return (
                  <li key={item.id} role="option" aria-selected={active}>
                    <button
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => selectResult(item)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                        active ? 'bg-brand-50 text-navy-950' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {categoryIcon(item.category)}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-navy-950">
                            {item.title}
                          </p>
                          <p className="truncate text-xs text-slate-500">{item.subtitle}</p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                        {item.category}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {/* Footer keyboard hints */}
        <footer className="flex items-center justify-between border-t border-slate-100 bg-slate-50/80 px-4 py-2 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <CornerDownLeft size={12} /> Enter to open · ↑↓ to navigate
          </span>
          <span>Esc to close</span>
        </footer>
      </div>
      </div>
    </ModalPortal>
  )
}
