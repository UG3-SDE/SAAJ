import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  CalendarClock,
  CalendarDays,
  Check,
  Clock,
  Download,
  GraduationCap,
  LayoutGrid,
  Link2,
  List,
  MapPin,
  Pin,
  RotateCcw,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react'
import FreeRoomsPanel from '../components/schedules/FreeRoomsPanel'
import PlanStudyGroupModal from '../components/schedules/PlanStudyGroupModal'
import { Loading } from '../components/ProtectedRoute'
import { Notice, btnCls } from '../components/ui'
import { extractErrorMessage } from '../lib/api'
import { useAuth } from '../lib/auth'
import {
  ACADEMIC_DAYS,
  DAY_LABELS,
  clearSavedCohort,
  clearTimetablePreferences,
  detectScheduleConflicts,
  downloadTimetableIcs,
  fetchAllSchedules,
  fetchScheduleMeta,
  fetchSchedules,
  fetchTimetablePreferences,
  findAmbiguousMultiSectionModules,
  getTodayAcademicDay,
  loadSavedCohort,
  removePinnedModule,
  replacePinnedSectionForModule,
  saveCohort,
  saveTimetablePreferences,
  validateCohortAgainstMeta,
  type AcademicDay,
  type AmbiguousCourseSection,
  type LectureSession,
  type SavedCohort,
  type ScheduleMeta,
} from '../lib/schedules'

type ViewMode = 'grid' | 'list'
type BrowseTab = 'browse' | 'mine' | 'rooms'

const PAGE_SIZE = 200

export default function Schedules() {
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const [searchParams, setSearchParams] = useSearchParams()

  const hasUrlParams = Boolean(
    searchParams.get('department') ||
      searchParams.get('level') ||
      searchParams.get('major') ||
      searchParams.get('day') ||
      searchParams.get('search') ||
      searchParams.get('tab'),
  )

  const [meta, setMeta] = useState<ScheduleMeta | null>(null)
  const [metaError, setMetaError] = useState('')
  const [filterNotice, setFilterNotice] = useState('')
  const [exportNotice, setExportNotice] = useState('')

  const [tab, setTab] = useState<BrowseTab>(() => {
    const t = searchParams.get('tab')
    return t === 'mine' || t === 'rooms' ? t : 'browse'
  })
  const [view, setView] = useState<ViewMode>('grid')
  const [department, setDepartment] = useState(
    hasUrlParams ? (searchParams.get('department') ?? '') : '',
  )
  const [level, setLevel] = useState(hasUrlParams ? (searchParams.get('level') ?? '') : '')
  const [major, setMajor] = useState(hasUrlParams ? (searchParams.get('major') ?? '') : '')
  const [day, setDay] = useState<string>(searchParams.get('day') ?? '')
  const [searchInput, setSearchInput] = useState(searchParams.get('search') ?? '')
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get('search') ?? '')

  const [savedCohort, setSavedCohort] = useState<SavedCohort | null>(() => loadSavedCohort(userId))
  const [pinnedSessionIds, setPinnedSessionIds] = useState<string[]>([])
  const [savingPref, setSavingPref] = useState(false)
  const [browseAll, setBrowseAll] = useState(false)
  const [plannerOpen, setPlannerOpen] = useState(false)
  const [plannerLocation, setPlannerLocation] = useState('')
  const [copiedLink, setCopiedLink] = useState(false)
  const [exporting, setExporting] = useState(false)

  const [sessions, setSessions] = useState<LectureSession[]>([])
  const [unfilteredMineSessions, setUnfilteredMineSessions] = useState<LectureSession[]>([])
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [resultsTruncated, setResultsTruncated] = useState(false)
  const [loadingSessions, setLoadingSessions] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [sessionsError, setSessionsError] = useState('')

  // Request-generation & abort refs prevent stale Load More or account-switch responses from mutating state
  const requestGenRef = useRef(0)
  const loadMoreControllerRef = useRef<AbortController | null>(null)

  // Reset account-specific state immediately whenever the authenticated account changes
  useEffect(() => {
    requestGenRef.current += 1
    loadMoreControllerRef.current?.abort()
    loadMoreControllerRef.current = null
    setLoadingMore(false)
    setSavedCohort(loadSavedCohort(userId))
    setPinnedSessionIds([])
    setSessions([])
    setUnfilteredMineSessions([])
    setHasMore(false)
    setResultsTruncated(false)
  }, [userId])

  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const today = useMemo(() => getTodayAcademicDay(), [])

  // Debounce search input
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchInput), 180)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  // Sync active filters to URL for shareable links
  useEffect(() => {
    const next = new URLSearchParams()
    if (tab === 'mine' || tab === 'rooms') next.set('tab', tab)
    if (tab === 'browse') {
      if (department) next.set('department', department)
      if (level) next.set('level', level)
      if (major) next.set('major', major)
    }
    if (tab !== 'rooms') {
      if (day) next.set('day', day)
      if (debouncedSearch.trim()) next.set('search', debouncedSearch.trim())
    }
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true })
    }
  }, [tab, department, level, major, day, debouncedSearch, searchParams, setSearchParams])

  const showQuickPicker =
    tab === 'browse' && !department && !day && !debouncedSearch.trim() && !browseAll

  // Load metadata + account-scoped backend preferences once
  const loadMetaAndPreferences = useCallback(
    async (signal?: AbortSignal) => {
      setMetaError('')
      try {
        const data = await fetchScheduleMeta(signal)
        if (signal?.aborted) return
        setMeta(data)

        // Validate URL day param if supplied
        if (day && day !== 'appointment' && !ACADEMIC_DAYS.includes(day as AcademicDay)) {
          setFilterNotice(`Day filter "${day}" is not valid in the UKH Sat–Thu week and was cleared.`)
          setDay('')
        }

        // Load account-scoped saved preferences from backend
        let loadedCohort = loadSavedCohort(userId)
        try {
          const prefs = await fetchTimetablePreferences(signal)
          if (signal?.aborted) return
          setPinnedSessionIds(prefs.pinnedSessionIds ?? [])
          if (prefs.department) {
            loadedCohort = { department: prefs.department, level: prefs.level, major: prefs.major }
            saveCohort(loadedCohort, userId)
            if (prefs.outdated) {
              setFilterNotice(
                'Your saved timetable section is outdated for this semester. Please select your updated section.',
              )
            }
          } else {
            loadedCohort = null
            clearSavedCohort(userId)
          }
        } catch (prefErr) {
          if (prefErr instanceof DOMException && prefErr.name === 'AbortError') return
        }
        setSavedCohort(loadedCohort)

        if (hasUrlParams) {
          const validated = validateCohortAgainstMeta(
            {
              department: searchParams.get('department') ?? '',
              level: searchParams.get('level') ?? '',
              major: searchParams.get('major') ?? '',
            },
            data,
          )
          setDepartment(validated.cohort.department)
          setLevel(validated.cohort.level)
          setMajor(validated.cohort.major)
          if (validated.invalidReason) {
            setFilterNotice(validated.invalidReason)
          }
        } else if (loadedCohort) {
          const validated = validateCohortAgainstMeta(loadedCohort, data)
          setDepartment(validated.cohort.department)
          setLevel(validated.cohort.level)
          setMajor(validated.cohort.major)
          if (validated.invalidReason) {
            setFilterNotice(validated.invalidReason)
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setMetaError(extractErrorMessage(err, 'Could not load timetable departments.'))
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId],
  )

  useEffect(() => {
    const controller = new AbortController()
    loadMetaAndPreferences(controller.signal)
    return () => controller.abort()
  }, [loadMetaAndPreferences])

  // Load first page (or complete pages for personal/single-section views) whenever filters change
  const loadFirstPage = useCallback(
    async (signal?: AbortSignal) => {
      // Cancel any outstanding Load More request and advance generation to defeat race conditions
      requestGenRef.current += 1
      const gen = requestGenRef.current
      loadMoreControllerRef.current?.abort()
      loadMoreControllerRef.current = null
      setLoadingMore(false)

      if (!meta || showQuickPicker || tab === 'rooms') {
        setSessions([])
        setPage(0)
        setHasMore(false)
        setResultsTruncated(false)
        setLoadingSessions(false)
        setSessionsError('')
        return
      }
      setLoadingSessions(true)
      setSessionsError('')
      setPage(0)
      setResultsTruncated(false)
      try {
        const needsCompleteSet = tab === 'mine' || (Boolean(department) && Boolean(major))
        if (needsCompleteSet) {
          const allRes = await fetchAllSchedules(
            {
              mine: tab === 'mine',
              department: tab === 'browse' ? department : '',
              level: tab === 'browse' ? level : '',
              major: tab === 'browse' ? major : '',
              day,
              search: debouncedSearch,
            },
            signal,
            PAGE_SIZE,
          )
          if (!signal?.aborted && gen === requestGenRef.current) {
            setSessions(allRes.items)
            if (tab === 'mine' && !day && !debouncedSearch.trim()) {
              setUnfilteredMineSessions(allRes.items)
            }
            setHasMore(false)
            setResultsTruncated(allRes.truncated)
          }
        } else {
          const result = await fetchSchedules(
            {
              mine: false,
              department,
              level,
              major,
              day,
              search: debouncedSearch,
              page: 0,
              size: PAGE_SIZE,
            },
            signal,
          )
          if (!signal?.aborted && gen === requestGenRef.current) {
            setSessions(result.items)
            setHasMore(result.hasMore)
            setResultsTruncated(false)
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (!signal?.aborted && gen === requestGenRef.current) {
          setSessionsError(extractErrorMessage(err, 'Could not load lecture sessions.'))
        }
      } finally {
        if (!signal?.aborted && gen === requestGenRef.current) {
          setLoadingSessions(false)
        }
      }
    },
    [meta, showQuickPicker, tab, department, level, major, day, debouncedSearch],
  )

  useEffect(() => {
    const controller = new AbortController()
    loadFirstPage(controller.signal)
    return () => {
      controller.abort()
      loadMoreControllerRef.current?.abort()
    }
  }, [loadFirstPage])

  // Ensure pinned course labels remain visible for unpinning even when landing with a day/search filter
  useEffect(() => {
    if (tab !== 'mine' || pinnedSessionIds.length === 0 || unfilteredMineSessions.length > 0) return
    const controller = new AbortController()
    fetchAllSchedules({ mine: true }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted && !res.truncated) {
          setUnfilteredMineSessions(res.items)
        }
      })
      .catch(() => {})
    return () => controller.abort()
  }, [tab, pinnedSessionIds.length, unfilteredMineSessions.length])

  async function handleLoadMore() {
    if (loadingMore || !hasMore) return
    const gen = requestGenRef.current
    const nextPage = page + 1
    loadMoreControllerRef.current?.abort()
    const controller = new AbortController()
    loadMoreControllerRef.current = controller
    setLoadingMore(true)
    try {
      const result = await fetchSchedules(
        {
          mine: tab === 'mine',
          department: tab === 'browse' ? department : '',
          level: tab === 'browse' ? level : '',
          major: tab === 'browse' ? major : '',
          day,
          search: debouncedSearch,
          page: nextPage,
          size: PAGE_SIZE,
        },
        controller.signal,
      )
      if (controller.signal.aborted || gen !== requestGenRef.current) return
      setSessions((prev) => {
        const seen = new Set(prev.map((s) => s.id))
        const appended = result.items.filter((s) => !seen.has(s.id))
        return [...prev, ...appended]
      })
      setPage(nextPage)
      setHasMore(result.hasMore)
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      if (gen === requestGenRef.current) {
        setSessionsError(extractErrorMessage(err, 'Could not load additional sessions.'))
      }
    } finally {
      if (gen === requestGenRef.current) {
        setLoadingMore(false)
      }
    }
  }

  const selectedDeptObj = useMemo(
    () => meta?.departments.find((d) => d.code === department) ?? null,
    [meta, department],
  )
  const levelOptions = selectedDeptObj?.levels ?? []
  const selectedLevelObj = useMemo(
    () => levelOptions.find((l) => l.level === level) ?? null,
    [levelOptions, level],
  )
  const majorOptions = selectedLevelObj?.majors ?? []

  function handleDepartmentChange(nextDept: string) {
    setFilterNotice('')
    setDepartment(nextDept)
    setLevel('')
    setMajor('')
  }

  function handleLevelChange(nextLevel: string) {
    setFilterNotice('')
    setLevel(nextLevel)
    setMajor('')
  }

  function handleResetFilters() {
    setFilterNotice('')
    setExportNotice('')
    setDepartment('')
    setLevel('')
    setMajor('')
    setDay('')
    setSearchInput('')
    setDebouncedSearch('')
    setBrowseAll(false)
  }

  function handleJumpToSavedCohort() {
    if (!savedCohort) return
    setTab('browse')
    setDepartment(savedCohort.department)
    setLevel(savedCohort.level)
    setMajor(savedCohort.major)
    setDay('')
    setSearchInput('')
    setDebouncedSearch('')
    setFilterNotice('')
  }

  const isCurrentCohortSaved =
    !!savedCohort &&
    savedCohort.department === department &&
    savedCohort.level === level &&
    savedCohort.major === major

  async function handleToggleSaveCohort() {
    if (!department || savingPref) return
    setSavingPref(true)
    setFilterNotice('')
    try {
      if (isCurrentCohortSaved) {
        await clearTimetablePreferences()
        clearSavedCohort(userId)
        setSavedCohort(null)
        setPinnedSessionIds([])
      } else {
        const saved = await saveTimetablePreferences({
          department,
          level,
          major,
          pinnedSessionIds,
        })
        const next: SavedCohort = {
          department: saved.department,
          level: saved.level,
          major: saved.major,
        }
        saveCohort(next, userId)
        setSavedCohort(next)
      }
    } catch (err) {
      setFilterNotice(extractErrorMessage(err, 'Could not update your saved timetable section.'))
    } finally {
      setSavingPref(false)
    }
  }

  async function handlePinSectionForCourse(moduleCode: string, section: AmbiguousCourseSection) {
    if (savingPref) return
    setSavingPref(true)
    setFilterNotice('')
    try {
      // Always fetch complete unfiltered weekly sessions for both the target section and My Courses
      // so active day or search filters never cause partial section pinning.
      const [sectionRes, mineRes] = await Promise.all([
        fetchAllSchedules({
          department: section.department,
          level: section.level,
          major: section.major,
        }),
        fetchAllSchedules({ mine: true }),
      ])

      if (sectionRes.truncated || mineRes.truncated) {
        setFilterNotice(
          'Could not save section selection because timetable results were incomplete. Please try again.',
        )
        return
      }

      const normalizedCode = moduleCode.trim().toLowerCase()
      const completeSectionSessionIds = sectionRes.items
        .filter((s) => s.moduleCode.trim().toLowerCase() === normalizedCode)
        .map((s) => s.id)

      if (completeSectionSessionIds.length === 0) {
        setFilterNotice(`No sessions found for ${moduleCode} in ${section.label}.`)
        return
      }

      const updatedPins = replacePinnedSectionForModule(
        pinnedSessionIds,
        moduleCode,
        completeSectionSessionIds,
        [...mineRes.items, ...sectionRes.items],
      )
      const saved = await saveTimetablePreferences({
        department: savedCohort?.department ?? '',
        level: savedCohort?.level ?? '',
        major: savedCohort?.major ?? '',
        pinnedSessionIds: updatedPins,
      })
      setPinnedSessionIds(saved.pinnedSessionIds)
      setUnfilteredMineSessions(mineRes.items)
      await loadFirstPage()
    } catch (err) {
      setFilterNotice(
        extractErrorMessage(
          err,
          'Could not pin that section because complete weekly sessions could not be retrieved.',
        ),
      )
    } finally {
      setSavingPref(false)
    }
  }

  async function handleUnpinCourse(moduleCode: string) {
    if (savingPref) return
    setSavingPref(true)
    setFilterNotice('')
    try {
      // Always resolve pinned session IDs against the complete unfiltered weekly My Courses set
      const mineRes = await fetchAllSchedules({ mine: true })
      if (mineRes.truncated) {
        setFilterNotice(
          'Could not remove pinned section because complete timetable results could not be loaded.',
        )
        return
      }
      const updatedPins = removePinnedModule(pinnedSessionIds, moduleCode, mineRes.items)
      const saved = await saveTimetablePreferences({
        department: savedCohort?.department ?? '',
        level: savedCohort?.level ?? '',
        major: savedCohort?.major ?? '',
        pinnedSessionIds: updatedPins,
      })
      setPinnedSessionIds(saved.pinnedSessionIds)
      setUnfilteredMineSessions(mineRes.items)
      await loadFirstPage()
    } catch (err) {
      setFilterNotice(extractErrorMessage(err, 'Could not remove pinned section.'))
    } finally {
      setSavingPref(false)
    }
  }

  async function handleClearAllPins() {
    if (savingPref) return
    setSavingPref(true)
    setFilterNotice('')
    try {
      const saved = await saveTimetablePreferences({
        department: savedCohort?.department ?? '',
        level: savedCohort?.level ?? '',
        major: savedCohort?.major ?? '',
        pinnedSessionIds: [],
      })
      setPinnedSessionIds(saved.pinnedSessionIds)
      await loadFirstPage()
    } catch (err) {
      setFilterNotice(extractErrorMessage(err, 'Could not clear pinned sections.'))
    } finally {
      setSavingPref(false)
    }
  }

  async function handleExportCalendar() {
    if (exporting) return
    setExporting(true)
    setExportNotice('')
    try {
      let complete = sessions
      let truncated = resultsTruncated
      if (hasMore) {
        const fetched = await fetchAllSchedules({
          mine: tab === 'mine',
          department: tab === 'browse' ? department : '',
          level: tab === 'browse' ? level : '',
          major: tab === 'browse' ? major : '',
          day,
          search: debouncedSearch,
        })
        complete = fetched.items
        truncated = fetched.truncated
      }

      if (truncated) {
        setExportNotice(
          'Export cancelled: too many matching sessions to guarantee a complete calendar. Narrow by department, level, or section first.',
        )
        return
      }

      const parts = [
        'ukh-timetable',
        tab === 'mine' ? 'my-courses' : department || 'all',
        level,
        major,
        day,
      ]
        .filter(Boolean)
        .map((p) => p.toLowerCase().replace(/[^a-z0-9]+/g, '-'))

      const result = downloadTimetableIcs(
        complete,
        parts.join('-'),
        meta?.term ?? meta?.termLabel,
      )

      if (result.semesterExpired) {
        setExportNotice('This semester has already ended; no upcoming calendar events were exported.')
      } else if (result.eventCount === 0) {
        setExportNotice('No scheduled lectures (excluding by-appointment modules) to export.')
      } else if (result.provisionalSingleWeek) {
        setExportNotice(
          `Exported 1 upcoming week (${result.eventCount} lectures). Official semester end dates are not yet configured, so recurring semester-long events were not generated.`,
        )
      }
    } catch (err) {
      setExportNotice(extractErrorMessage(err, 'Could not export timetable calendar.'))
    } finally {
      setExporting(false)
    }
  }

  async function handleCopyShareLink() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopiedLink(true)
      window.setTimeout(() => setCopiedLink(false), 2000)
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  }

  const scheduledSessions = useMemo(
    () => sessions.filter((s) => !s.byAppointment && s.day !== null),
    [sessions],
  )
  const appointmentSessions = useMemo(
    () => sessions.filter((s) => s.byAppointment || s.day === null),
    [sessions],
  )

  const dataIsComplete = !hasMore && !resultsTruncated

  const ambiguousCourses = useMemo(
    () => (tab === 'mine' && dataIsComplete ? findAmbiguousMultiSectionModules(sessions) : []),
    [tab, dataIsComplete, sessions],
  )

  const pinnedModulesSummary = useMemo(() => {
    if (pinnedSessionIds.length === 0) return []
    const pinSet = new Set(pinnedSessionIds)
    const source = unfilteredMineSessions.length > 0 ? unfilteredMineSessions : sessions
    const map = new Map<string, { code: string; label: string }>()
    for (const s of source) {
      if (!pinSet.has(s.id) || !s.moduleCode) continue
      const key = s.moduleCode.toLowerCase()
      if (!map.has(key)) {
        map.set(key, {
          code: s.moduleCode,
          label: `${s.moduleCode} (${s.departmentCode} ${s.level}${s.major ? ` · ${s.major}` : ''})`,
        })
      }
    }
    return [...map.values()]
  }, [pinnedSessionIds, unfilteredMineSessions, sessions])

  // Only flag personal schedule conflicts when complete data is loaded for a single cohort or unambiguous My Courses
  const showConflictCheck =
    dataIsComplete &&
    ((tab === 'mine' && ambiguousCourses.length === 0) || (!!department && !!major))
  const conflictIds = useMemo(
    () => (showConflictCheck ? detectScheduleConflicts(scheduledSessions) : new Set<string>()),
    [showConflictCheck, scheduledSessions],
  )

  const uniqueModulesCount = useMemo(() => {
    const keys = new Set(sessions.map((s) => s.moduleCode || s.moduleName))
    return keys.size
  }, [sessions])

  const visibleDays = useMemo<AcademicDay[]>(() => {
    if (day && day !== 'appointment') {
      return ACADEMIC_DAYS.filter((d) => d === day)
    }
    return [...ACADEMIC_DAYS]
  }, [day])

  const sessionsByDay = useMemo(() => {
    const map = new Map<AcademicDay, LectureSession[]>()
    for (const d of ACADEMIC_DAYS) map.set(d, [])
    for (const s of scheduledSessions) {
      if (s.day) {
        map.get(s.day)?.push(s)
      }
    }
    return map
  }, [scheduledSessions])

  const hasActiveFilters = Boolean(department || level || major || day || searchInput.trim())
  const showSectionTagOnCard = tab === 'mine' || !major
  const isBrowsingOtherThanSaved =
    tab === 'browse' && !!savedCohort && !isCurrentCohortSaved

  if (metaError && !meta) {
    return (
      <div className="campus-board space-y-5">
        <section className="campus-welcome">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.08] px-3 py-1 text-[11px] font-semibold uppercase tracking-[.14em] text-white/90">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.85)]" />
            Academic Timetable · UKH
          </p>
          <h1 className="my-4 text-3xl font-semibold tracking-[-.04em] sm:text-4xl lg:text-[46px] lg:leading-[1.08]">
            Lecture Timetable
          </h1>
        </section>
        <div className="board-panel">
          <Notice kind="error">{metaError}</Notice>
          <button type="button" className={btnCls} onClick={() => loadMetaAndPreferences()}>
            Try again
          </button>
        </div>
      </div>
    )
  }

  if (!meta) {
    return (
      <div className="campus-board space-y-5">
        <section className="campus-welcome">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.08] px-3 py-1 text-[11px] font-semibold uppercase tracking-[.14em] text-white/90">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.85)]" />
            Academic Timetable · UKH
          </p>
          <h1 className="my-4 text-3xl font-semibold tracking-[-.04em] sm:text-4xl lg:text-[46px] lg:leading-[1.08]">
            Lecture Timetable
          </h1>
        </section>
        <div className="board-panel">
          <Loading label="Loading lecture timetable…" />
        </div>
      </div>
    )
  }

  const selectControlCls =
    'min-h-[42px] sm:min-h-[38px] w-full cursor-pointer rounded-full border border-slate-200/90 bg-white/95 px-3.5 py-2 text-base sm:text-sm font-medium text-navy-950 shadow-2xs transition hover:border-slate-300 focus:border-brand-600 focus:bg-white focus:outline-none focus:ring-3 focus:ring-brand-500/15 disabled:cursor-not-allowed disabled:bg-slate-100/90 disabled:text-slate-400'

  return (
    <div className="campus-board space-y-5 min-w-0">
      {/* Campus Hero Header */}
      <section className="campus-welcome">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.08] px-3 py-1 text-[11px] font-semibold uppercase tracking-[.14em] text-white/90">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.85)]" />
              {meta.termLabel}
            </p>
            <h1 className="my-4 text-3xl font-semibold tracking-[-.04em] sm:text-4xl lg:text-[46px] lg:leading-[1.08]">
              Lecture Timetable
            </h1>
            <p className="max-w-xl text-sm text-white/80 sm:text-[15px]">
              All times in Erbil local time · Unrestricted access to all {meta.departments.length} UKH
              departments.
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5 text-sm font-semibold">
              <button
                type="button"
                onClick={() => {
                  setPlannerLocation('')
                  setPlannerOpen(true)
                }}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-white px-5 py-2.5 text-navy-950 shadow-[0_10px_28px_-8px_rgba(255,255,255,0.45)] transition hover:bg-slate-50 active:scale-[0.98]"
              >
                <Sparkles size={15} />
                Plan Study Group
              </button>
              <Link
                to="/calendar"
                className="glass-pill inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-white transition hover:bg-white/15 active:scale-[0.98]"
              >
                <CalendarDays size={15} />
                Academic Calendar <ArrowRight size={15} />
              </Link>
            </div>
          </div>

          <div className="glass-pill grid grid-cols-3 divide-x divide-white/15 rounded-2xl px-1 py-3 text-center sm:min-w-[300px] lg:mb-1">
            <div className="px-3.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[.12em] text-white/65">
                Depts
              </p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">
                {meta.departments.length}
              </p>
            </div>
            <div className="px-3.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[.12em] text-white/65">
                Sessions
              </p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">
                {showQuickPicker ? meta.totalSessions : sessions.length}
              </p>
            </div>
            <div className="px-3.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[.12em] text-white/65">
                Modules
              </p>
              <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-white">
                {showQuickPicker ? '—' : uniqueModulesCount}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Unified Frosted Mode & Filter Toolbar */}
      <div className="glass-surface space-y-4 rounded-3xl p-4 sm:p-5">
        {/* Top bar: mode tabs + saved cohort jump + view toggle */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="tablist"
              aria-label="Timetable sections"
              className="inline-flex max-w-full overflow-x-auto rounded-full border border-slate-200/90 bg-slate-100/80 p-1 shadow-inner"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'browse'}
                onClick={() => setTab('browse')}
                className={`shrink-0 whitespace-nowrap cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  tab === 'browse'
                    ? 'bg-navy-950 text-white shadow-sm'
                    : 'text-slate-600 hover:text-navy-950'
                }`}
              >
                Browse Timetables
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'mine'}
                onClick={() => setTab('mine')}
                className={`shrink-0 whitespace-nowrap cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  tab === 'mine'
                    ? 'bg-navy-950 text-white shadow-sm'
                    : 'text-slate-600 hover:text-navy-950'
                }`}
              >
                My Courses
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'rooms'}
                onClick={() => setTab('rooms')}
                className={`shrink-0 whitespace-nowrap cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  tab === 'rooms'
                    ? 'bg-navy-950 text-white shadow-sm'
                    : 'text-slate-600 hover:text-navy-950'
                }`}
              >
                Free Rooms
              </button>
            </div>

            {isBrowsingOtherThanSaved && savedCohort && (
              <button
                type="button"
                onClick={handleJumpToSavedCohort}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-emerald-200/90 bg-emerald-50/90 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
              >
                <BookmarkCheck size={13} />
                My section: {savedCohort.department}
                {savedCohort.level ? ` · ${savedCohort.level}` : ''}
                {savedCohort.major ? ` · ${savedCohort.major}` : ''}
              </button>
            )}
          </div>

          {tab !== 'rooms' && (
            <div
              role="group"
              aria-label="Timetable view"
              className="inline-flex self-start rounded-full border border-slate-200/90 bg-slate-100/80 p-1 shadow-inner lg:self-auto"
            >
              <button
                type="button"
                onClick={() => setView('grid')}
                aria-pressed={view === 'grid'}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  view === 'grid'
                    ? 'bg-navy-950 text-white shadow-sm'
                    : 'text-slate-600 hover:text-navy-950'
                }`}
              >
                <LayoutGrid size={13} />
                Weekly Grid
              </button>
              <button
                type="button"
                onClick={() => setView('list')}
                aria-pressed={view === 'list'}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  view === 'list'
                    ? 'bg-navy-950 text-white shadow-sm'
                    : 'text-slate-600 hover:text-navy-950'
                }`}
              >
                <List size={13} />
                List
              </button>
            </div>
          )}
        </div>

        {/* Timetable filters (when not in Free Rooms tab) */}
        {tab !== 'rooms' && (
          <>
            {/* Mobile-only collapsible filter trigger */}
            <div className="flex items-center justify-between border-t border-slate-200/70 pt-3.5 sm:hidden">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                aria-expanded={mobileFiltersOpen}
                className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-full border border-slate-200/90 bg-white px-4 py-2 text-xs font-semibold text-navy-950 shadow-2xs"
              >
                <Search size={14} aria-hidden="true" />
                {mobileFiltersOpen ? 'Hide filters' : 'Filters & search'}
                {[department, level, major, day, searchInput.trim()].filter(Boolean).length > 0 && (
                  <span className="rounded-full bg-navy-950 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                    {[department, level, major, day, searchInput.trim()].filter(Boolean).length}
                  </span>
                )}
              </button>
              {(department || level || major || day || searchInput.trim()) && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="cursor-pointer text-xs font-semibold text-brand-700 hover:underline"
                >
                  Reset
                </button>
              )}
            </div>

            <section
              aria-label="Timetable filters"
              className={`border-t border-slate-200/70 pt-4 ${
                mobileFiltersOpen ? 'block' : 'hidden sm:block'
              }`}
            >
              <form
                role="search"
                onSubmit={(e) => e.preventDefault()}
                className={`grid gap-3 ${
                  tab === 'browse' ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-1'
                }`}
              >
                {tab === 'browse' && (
                  <>
                    <div>
                      <label
                        htmlFor="schedule-dept"
                        className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500"
                      >
                        Department
                      </label>
                      <select
                        id="schedule-dept"
                        value={department}
                        onChange={(e) => handleDepartmentChange(e.target.value)}
                        className={selectControlCls}
                      >
                        <option value="">All Departments ({meta.departments.length})</option>
                        {meta.departments.map((d) => (
                          <option key={d.code} value={d.code}>
                            {d.code} — {d.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="schedule-level"
                        className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500"
                      >
                        Academic Level
                      </label>
                      <select
                        id="schedule-level"
                        value={level}
                        onChange={(e) => handleLevelChange(e.target.value)}
                        disabled={!department}
                        className={selectControlCls}
                      >
                        <option value="">{department ? 'All Levels' : 'Select department first'}</option>
                        {levelOptions.map((l) => (
                          <option key={l.level} value={l.level}>
                            {l.level}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="schedule-major"
                        className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500"
                      >
                        Major / Section
                      </label>
                      <select
                        id="schedule-major"
                        value={major}
                        onChange={(e) => {
                          setFilterNotice('')
                          setMajor(e.target.value)
                        }}
                        disabled={!level}
                        className={selectControlCls}
                      >
                        <option value="">{level ? 'All Majors / Sections' : 'Select level first'}</option>
                        {majorOptions.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <div>
                  <label
                    htmlFor="schedule-search"
                    className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500"
                  >
                    Search
                  </label>
                  <div className="relative">
                    <Search
                      size={15}
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      id="schedule-search"
                      type="search"
                      placeholder="Module code, name, room, or instructor…"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      className="min-h-[42px] sm:min-h-[38px] w-full rounded-full border border-slate-200/90 bg-white/95 py-2 pl-10 pr-9 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs transition hover:border-slate-300 focus:border-brand-600 focus:bg-white focus:outline-none focus:ring-3 focus:ring-brand-500/15"
                    />
                    {searchInput && (
                      <button
                        type="button"
                        onClick={() => setSearchInput('')}
                        aria-label="Clear search"
                        className="absolute right-2.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </form>

              {/* Day pills + quick actions */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200/70 pt-3.5">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by day">
                  <button
                    type="button"
                    onClick={() => setDay('')}
                    aria-pressed={day === ''}
                    className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      day === ''
                        ? 'bg-navy-950 text-white shadow-sm'
                        : 'border border-slate-200/85 bg-white/85 text-slate-600 hover:bg-white hover:text-navy-950'
                    }`}
                  >
                    All days
                  </button>
                  {ACADEMIC_DAYS.map((d) => {
                    const isToday = d === today
                    const active = day === d
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDay(active ? '' : d)}
                        aria-pressed={active}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                          active
                            ? 'bg-navy-950 text-white shadow-sm'
                            : isToday
                              ? 'border border-brand-300 bg-brand-50/90 text-navy-950 hover:bg-brand-100/70'
                              : 'border border-slate-200/85 bg-white/85 text-slate-600 hover:bg-white hover:text-navy-950'
                        }`}
                      >
                        {isToday && (
                          <span
                            aria-hidden="true"
                            className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-sky-300' : 'bg-brand-600'}`}
                          />
                        )}
                        {d}
                        {isToday ? ' · Today' : ''}
                      </button>
                    )
                  })}
                  <button
                    type="button"
                    onClick={() => setDay(day === 'appointment' ? '' : 'appointment')}
                    aria-pressed={day === 'appointment'}
                    className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      day === 'appointment'
                        ? 'bg-navy-950 text-white shadow-sm'
                        : 'border border-slate-200/85 bg-white/85 text-slate-600 hover:bg-white hover:text-navy-950'
                    }`}
                  >
                    By appointment
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {tab === 'browse' && department && (
                    <button
                      type="button"
                      disabled={savingPref}
                      onClick={handleToggleSaveCohort}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
                        isCurrentCohortSaved
                          ? 'border border-emerald-200/90 bg-emerald-50/90 text-emerald-800 hover:bg-emerald-100'
                          : 'border border-slate-200/90 bg-white text-navy-950 shadow-2xs hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {isCurrentCohortSaved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}
                      {isCurrentCohortSaved ? 'Saved as my section' : 'Save as my section'}
                    </button>
                  )}
                  {!showQuickPicker && scheduledSessions.length > 0 && (
                    <button
                      type="button"
                      disabled={exporting}
                      onClick={handleExportCalendar}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-3.5 py-1.5 text-xs font-semibold text-navy-950 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-60"
                    >
                      <Download size={13} />
                      {exporting
                        ? 'Exporting…'
                        : day || debouncedSearch.trim()
                          ? 'Export filtered .ics'
                          : 'Export .ics'}
                    </button>
                  )}
                  {tab === 'browse' && department && (
                    <button
                      type="button"
                      onClick={handleCopyShareLink}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-3.5 py-1.5 text-xs font-semibold text-navy-950 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50"
                    >
                      {copiedLink ? <Check size={13} className="text-emerald-600" /> : <Link2 size={13} />}
                      {copiedLink ? 'Link copied' : 'Share link'}
                    </button>
                  )}
                  {(hasActiveFilters || browseAll) && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-white hover:text-navy-950"
                    >
                      <RotateCcw size={13} />
                      Reset
                    </button>
                  )}
                </div>
              </div>
            </section>
          </>
        )}
      </div>

      {filterNotice && (
        <div className="board-panel py-4">
          <Notice kind="error">{filterNotice}</Notice>
        </div>
      )}

      {exportNotice && (
        <div
          role="status"
          className="rounded-2xl border border-brand-200/80 bg-white/95 px-4 py-3 text-xs font-medium text-brand-900 shadow-xs"
        >
          {exportNotice}
        </div>
      )}

      {/* Free Rooms Finder tab OR Timetable Content */}
      {tab === 'rooms' ? (
        <div className="board-panel">
          <FreeRoomsPanel
            onPlanInRoom={(roomLabel) => {
              setPlannerLocation(roomLabel)
              setPlannerOpen(true)
            }}
          />
        </div>
      ) : showQuickPicker ? (
        <section aria-label="Choose your department" className="board-panel">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-navy-950/10 bg-navy-950/[0.045] text-navy-950">
                <GraduationCap size={18} />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold tracking-tight text-navy-950">
                  Pick your department to view your timetable
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  Browse any UKH department, level, or section. Save your section once to
                  personalize your Dashboard, Academic Calendar, and My Courses.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBrowseAll(true)}
              className="self-start cursor-pointer rounded-full border border-slate-200/90 bg-white px-4 py-2 text-xs font-semibold text-navy-950 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 sm:self-auto"
            >
              Browse all {meta.totalSessions} sessions
            </button>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {meta.departments.map((d) => (
              <button
                key={d.code}
                type="button"
                onClick={() => handleDepartmentChange(d.code)}
                className="group flex cursor-pointer flex-col items-start rounded-2xl border border-slate-200/85 bg-white/95 p-4 text-left shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-navy-950/25 hover:bg-white hover:shadow-md"
              >
                <span className="rounded-lg border border-navy-950/10 bg-navy-950/[0.05] px-2.5 py-1 font-mono text-xs font-bold tracking-wide text-navy-950 transition-colors group-hover:border-navy-950 group-hover:bg-navy-950 group-hover:text-white">
                  {d.code}
                </span>
                <span className="mt-3 line-clamp-2 text-[13px] font-semibold leading-snug text-navy-950">
                  {d.name}
                </span>
                <span className="mt-1.5 font-mono text-[11px] text-slate-500">
                  {d.levels.length} {d.levels.length === 1 ? 'level' : 'levels'}
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <div className="space-y-4">
          {/* Pinned sections management bar in My Courses */}
          {tab === 'mine' && pinnedSessionIds.length > 0 && !loadingSessions && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-brand-200/80 bg-white/95 px-4 py-3 text-xs shadow-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 font-semibold text-navy-950">
                  <Pin size={13} className="text-brand-600" />
                  Pinned sections:
                </span>
                {pinnedModulesSummary.length > 0 ? (
                  pinnedModulesSummary.map((pm) => (
                    <button
                      key={pm.code}
                      type="button"
                      disabled={savingPref}
                      onClick={() => handleUnpinCourse(pm.code)}
                      aria-label={`Unpin ${pm.code}`}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-brand-200 bg-brand-50/70 px-2.5 py-0.5 font-medium text-brand-800 hover:bg-brand-100 disabled:opacity-60"
                    >
                      {pm.label}
                      <X size={11} />
                    </button>
                  ))
                ) : (
                  <span className="text-brand-800">{pinnedSessionIds.length} pinned</span>
                )}
              </div>
              <button
                type="button"
                disabled={savingPref}
                onClick={handleClearAllPins}
                className="cursor-pointer font-semibold text-brand-700 hover:underline disabled:opacity-60"
              >
                Clear all pins
              </button>
            </div>
          )}

          {resultsTruncated && !loadingSessions && (
            <div className="board-panel py-4">
              <Notice kind="error">
                Results exceeded the safety page limit and are truncated. Conflict detection and
                calendar export are disabled until you narrow your filters.
              </Notice>
            </div>
          )}

          {/* Multi-section disambiguation prompt in My Courses */}
          {tab === 'mine' && ambiguousCourses.length > 0 && !loadingSessions && (
            <section
              aria-label="Resolve multiple sections"
              className="rounded-2xl border border-amber-200 bg-amber-50/95 p-4 shadow-xs"
            >
              <p className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                <Pin size={14} />
                Some of your enrolled courses appear in multiple sections
              </p>
              <p className="mt-0.5 text-xs text-amber-800">
                Save your primary section under Browse Timetables, or pin your exact section below
                so other cohorts’ sessions are hidden.
              </p>
              <div className="mt-3 space-y-2">
                {ambiguousCourses.map((course) => (
                  <div
                    key={course.moduleCode}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-white px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-navy-900">
                      {course.moduleCode} · {course.moduleName}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {course.sections.map((sec) => (
                        <button
                          key={sec.cohortKey}
                          type="button"
                          disabled={savingPref}
                          onClick={() => handlePinSectionForCourse(course.moduleCode, sec)}
                          className="cursor-pointer rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-100 disabled:opacity-60"
                        >
                          Use {sec.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {conflictIds.size > 0 && !loadingSessions && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50/95 px-4 py-3 text-xs font-medium text-amber-900 shadow-xs"
            >
              <AlertTriangle size={16} className="shrink-0 text-amber-600" />
              <span>
                Time overlap detected on <strong>{conflictIds.size}</strong> sessions in this view.
                Check highlighted cards below.
              </span>
            </div>
          )}

          {/* Results area */}
          {sessionsError ? (
            <div className="board-panel">
              <Notice kind="error">{sessionsError}</Notice>
              <button type="button" className={btnCls} onClick={() => loadFirstPage()}>
                Try again
              </button>
            </div>
          ) : loadingSessions ? (
            <div className="board-panel">
              <Loading label="Loading lecture sessions…" />
            </div>
          ) : sessions.length === 0 ? (
            <div className="board-panel">
              <div className="board-empty mt-0 text-center">
                <CalendarClock size={26} className="mx-auto text-slate-400" />
                <h2 className="mt-3 text-base font-semibold text-navy-950">
                  {tab === 'mine'
                    ? 'No lectures matched your profile courses'
                    : 'No lecture sessions match these filters'}
                </h2>
                <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
                  {tab === 'mine'
                    ? 'Add your UKH module codes (for example, CSE301 or ENG101) to your student profile so your personal timetable appears here automatically.'
                    : 'Try broadening your department, level, day, or search keywords.'}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {tab === 'mine' ? (
                    <Link
                      to="/account/edit"
                      className="inline-flex items-center gap-1.5 rounded-full bg-navy-950 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-navy-800"
                    >
                      Update my courses
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-navy-950 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-navy-800"
                    >
                      <RotateCcw size={13} />
                      Reset filters
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Summary strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600">
                <p>
                  Showing <strong className="font-mono tabular-nums text-navy-950">{sessions.length}</strong>{' '}
                  {sessions.length === 1 ? 'session' : 'sessions'} across{' '}
                  <strong className="font-mono tabular-nums text-navy-950">{uniqueModulesCount}</strong>{' '}
                  {uniqueModulesCount === 1 ? 'module' : 'modules'}
                  {tab === 'browse' && !hasActiveFilters ? ` (of ${meta.totalSessions} total)` : ''}
                </p>
                {hasMore && (
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={handleLoadMore}
                    className="cursor-pointer font-semibold text-brand-700 hover:underline disabled:opacity-60"
                  >
                    {loadingMore ? 'Loading more sessions…' : 'Load more sessions →'}
                  </button>
                )}
              </div>

              {/* Scheduled Weekly Grid or List */}
              {day !== 'appointment' && scheduledSessions.length > 0 && (
                <div>
                  {view === 'grid' ? (
                    <div
                      className={`grid gap-3 ${
                        visibleDays.length === 1
                          ? 'grid-cols-1'
                          : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6'
                      }`}
                    >
                      {visibleDays.map((d) => {
                        const dayItems = sessionsByDay.get(d) ?? []
                        const isToday = d === today
                        if (visibleDays.length > 1 && dayItems.length === 0 && !department) {
                          return null
                        }
                        return (
                          <section
                            key={d}
                            aria-label={DAY_LABELS[d]}
                            className={`relative flex min-w-0 flex-col overflow-hidden rounded-[22px] border bg-white/92 shadow-[0_12px_30px_-16px_rgba(7,19,40,0.12),0_2px_6px_-2px_rgba(7,19,40,0.04)] ring-1 backdrop-blur-xl ${
                              isToday
                                ? 'border-brand-200/80 ring-brand-500/15'
                                : 'border-white/80 ring-slate-900/[0.06]'
                            }`}
                          >
                            {isToday && (
                              <span
                                aria-hidden="true"
                                className="absolute inset-x-0 top-0 h-[2.5px] bg-brand-600"
                              />
                            )}
                            <header
                              className={`flex items-center justify-between gap-2 border-b px-3.5 py-3 ${
                                isToday
                                  ? 'border-brand-200/70 bg-brand-50/45'
                                  : 'border-slate-200/75 bg-slate-50/75'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-1.5">
                                <h2
                                  className={`truncate font-display text-[13.5px] font-semibold tracking-tight ${
                                    isToday ? 'text-navy-950' : 'text-navy-900'
                                  }`}
                                >
                                  {DAY_LABELS[d]}
                                </h2>
                                {isToday && (
                                  <span className="shrink-0 rounded-full bg-brand-600/12 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-brand-700">
                                    Today
                                  </span>
                                )}
                              </div>
                              <span
                                className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 font-mono text-[11px] font-semibold tabular-nums ${
                                  isToday
                                    ? 'bg-navy-950 text-white'
                                    : dayItems.length > 0
                                      ? 'bg-slate-200/80 text-navy-950'
                                      : 'bg-slate-100 text-slate-400'
                                }`}
                              >
                                {dayItems.length}
                              </span>
                            </header>

                            <div className="flex flex-1 flex-col gap-2.5 p-2.5">
                              {dayItems.length === 0 ? (
                                <p className="py-8 text-center text-[11px] font-medium text-slate-400">
                                  No lectures
                                </p>
                              ) : (
                                dayItems.map((s) => (
                                  <SessionCard
                                    key={s.id}
                                    session={s}
                                    conflict={conflictIds.has(s.id)}
                                    showSection={showSectionTagOnCard}
                                    compact={visibleDays.length > 1}
                                  />
                                ))
                              )}
                            </div>
                          </section>
                        )
                      })}
                    </div>
                  ) : (
                    <ul
                      className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3"
                      aria-label="Lecture sessions list"
                    >
                      {scheduledSessions.map((s) => (
                        <li key={s.id} className="min-w-0">
                          <SessionCard
                            session={s}
                            conflict={conflictIds.has(s.id)}
                            showSection={showSectionTagOnCard}
                            showDay
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Bottom Load More button for >200 result sets */}
              {hasMore && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={handleLoadMore}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-navy-950 px-5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-navy-800 disabled:opacity-60"
                  >
                    {loadingMore ? 'Loading more…' : 'Load more sessions'}
                  </button>
                </div>
              )}

              {/* By appointment / flexible sessions */}
              {appointmentSessions.length > 0 && (
                <section className="board-panel" aria-label="By appointment sessions">
                  <div className="mb-4 flex items-center justify-between border-b border-slate-200/75 pb-3.5">
                    <div>
                      <h2 className="font-display text-base font-semibold tracking-tight text-navy-950">
                        By Appointment &amp; Flexible Modules
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Theses, dissertations, internships, and individually scheduled electives.
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-navy-950">
                      {appointmentSessions.length}
                    </span>
                  </div>
                  <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {appointmentSessions.map((s) => (
                      <li key={s.id} className="min-w-0">
                        <SessionCard
                          session={s}
                          conflict={false}
                          showSection={showSectionTagOnCard}
                          showDay={false}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>
      )}

      <PlanStudyGroupModal
        open={plannerOpen}
        onClose={() => {
          setPlannerOpen(false)
          setPlannerLocation('')
        }}
        meta={meta}
        initialDepartment={department || savedCohort?.department || ''}
        initialLevel={department ? level : savedCohort?.level || ''}
        initialMajor={department ? major : savedCohort?.major || ''}
        initialLocation={plannerLocation}
      />
    </div>
  )
}

function SessionCard({
  session,
  conflict,
  showSection,
  showDay = false,
  compact = false,
}: {
  session: LectureSession
  conflict: boolean
  showSection: boolean
  showDay?: boolean
  compact?: boolean
}) {
  const timeLabel = session.byAppointment
    ? 'By appointment'
    : session.startTime && session.endTime
      ? `${session.startTime}–${session.endTime}`
      : 'Time TBA'

  return (
    <article
      className={`flex h-full flex-col justify-between rounded-2xl border border-l-[3px] p-3 transition-all duration-150 ${
        conflict
          ? 'border-amber-200 border-l-amber-500 bg-amber-50/75'
          : 'border-slate-200/80 border-l-brand-600 bg-white/95 shadow-2xs hover:border-slate-300 hover:border-l-navy-950 hover:shadow-xs'
      }`}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
          <span className="inline-flex items-center gap-1 font-mono text-[11.5px] font-semibold tabular-nums text-navy-950">
            <Clock size={11.5} className="shrink-0 text-brand-600" />
            {showDay && session.day ? `${session.day} · ` : ''}
            {timeLabel}
          </span>
          {session.room && (
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200/85 bg-slate-50/90 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
              <MapPin size={10.5} className="shrink-0 text-slate-400" />
              {session.room}
            </span>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {session.moduleCode && (
            <span className="rounded-md border border-brand-200/70 bg-brand-50/90 px-1.5 py-0.5 font-mono text-[10.5px] font-bold tracking-tight text-brand-700">
              {session.moduleCode}
            </span>
          )}
          {session.credits && (
            <span className="font-mono text-[10.5px] font-medium text-slate-500">
              {session.credits} cr
            </span>
          )}
          {showSection && (
            <span className="rounded-md bg-navy-950/[0.06] px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-navy-900">
              {session.departmentCode} · {session.level}
              {session.major && session.major !== session.departmentCode ? ` · ${session.major}` : ''}
            </span>
          )}
          {conflict && (
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-200/80 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-900">
              <AlertTriangle size={10.5} />
              Overlap
            </span>
          )}
        </div>

        <h3
          className={`mt-2 font-semibold leading-snug tracking-tight text-navy-950 ${
            compact ? 'text-[13px]' : 'text-sm'
          }`}
        >
          {session.moduleName}
        </h3>

        <p className="mt-1.5 flex items-center gap-1.5 text-[11.5px] text-slate-500">
          <User size={11.5} className="shrink-0 text-slate-400" />
          <span className="truncate" title={session.moduleLeader}>
            {session.moduleLeader || 'TBA'}
          </span>
        </p>
      </div>
    </article>
  )
}
