import { useCallback, useEffect, useRef, useState } from 'react'
import { extractErrorMessage } from '../api'
import {
  fetchAllSchedules,
  fetchScheduleMeta,
  fetchTimetablePreferences,
  findAmbiguousMultiSectionModules,
  loadSavedCohort,
  saveCohort,
  type AmbiguousCourseGroup,
  type LectureSession,
  type SavedCohort,
  type ScheduleMeta,
  type TermConfig,
} from '../schedules'
import { listMyStudyGroups, type StudyGroup } from '../studyGroups'

export interface AcademicCalendarDataState {
  meta: ScheduleMeta | null
  term: TermConfig | null
  savedCohort: SavedCohort | null
  lectureSessions: LectureSession[]
  ambiguousCourses: AmbiguousCourseGroup[]
  lectureSourceMode: 'personalized' | 'cohort-fallback' | 'none'
  studyGroups: StudyGroup[]
  lecturesTruncated: boolean
  loading: boolean
  lecturesError: string
  groupsError: string
  reload: () => void
}

/**
 * Shared data loader for both My Day and Academic Calendar.
 * - Isolates state strictly per `userId` and cancels in-flight requests on account switch.
 * - Preserves partial availability: if lectures fail, study groups still render (and vice versa).
 * - Excludes unresolved multi-section lecture courses from confirmed personal lectures.
 */
export function useAcademicCalendarData(userId: string): AcademicCalendarDataState {
  const genRef = useRef(0)

  const [meta, setMeta] = useState<ScheduleMeta | null>(null)
  const [savedCohort, setSavedCohort] = useState<SavedCohort | null>(() => loadSavedCohort(userId))
  const [lectureSessions, setLectureSessions] = useState<LectureSession[]>([])
  const [ambiguousCourses, setAmbiguousCourses] = useState<AmbiguousCourseGroup[]>([])
  const [lectureSourceMode, setLectureSourceMode] = useState<
    'personalized' | 'cohort-fallback' | 'none'
  >('none')
  const [studyGroups, setStudyGroups] = useState<StudyGroup[]>([])
  const [lecturesTruncated, setLecturesTruncated] = useState(false)
  const [loading, setLoading] = useState(Boolean(userId))
  const [lecturesError, setLecturesError] = useState('')
  const [groupsError, setGroupsError] = useState('')

  // Immediately clear prior account data when switching accounts
  useEffect(() => {
    genRef.current += 1
    setSavedCohort(loadSavedCohort(userId))
    setLectureSessions([])
    setAmbiguousCourses([])
    setLectureSourceMode('none')
    setStudyGroups([])
    setLecturesTruncated(false)
    setLecturesError('')
    setGroupsError('')
    setLoading(Boolean(userId))
  }, [userId])

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!userId) {
        setLoading(false)
        return
      }
      genRef.current += 1
      const gen = genRef.current
      setLoading(true)
      setLecturesError('')
      setGroupsError('')

      const loadLectures = async () => {
        try {
          const [metaRes, prefRes] = await Promise.all([
            fetchScheduleMeta(signal),
            fetchTimetablePreferences(signal).catch(() => null),
          ])
          if (signal?.aborted || gen !== genRef.current) return
          setMeta(metaRes)

          let cohort: SavedCohort | null = loadSavedCohort(userId)
          if (prefRes) {
            if (prefRes.department) {
              cohort = {
                department: prefRes.department,
                level: prefRes.level,
                major: prefRes.major,
              }
              saveCohort(cohort, userId)
            } else {
              cohort = null
            }
          }
          setSavedCohort(cohort)

          const mineRes = await fetchAllSchedules({ mine: true }, signal)
          if (signal?.aborted || gen !== genRef.current) return

          const mineScheduled = mineRes.items.filter((s) => !s.byAppointment)
          if (mineScheduled.length > 0) {
            const ambiguous = mineRes.truncated
              ? []
              : findAmbiguousMultiSectionModules(mineScheduled)
            const ambCodes = new Set(ambiguous.map((a) => a.moduleCode.trim().toLowerCase()))
            const confirmed = mineScheduled.filter(
              (s) => !s.moduleCode || !ambCodes.has(s.moduleCode.trim().toLowerCase()),
            )
            setAmbiguousCourses(ambiguous)
            setLectureSessions(confirmed)
            setLectureSourceMode('personalized')
            setLecturesTruncated(mineRes.truncated)
            return
          }

          setAmbiguousCourses([])
          if (cohort) {
            const cohortRes = await fetchAllSchedules(
              { department: cohort.department, level: cohort.level, major: cohort.major },
              signal,
            )
            if (signal?.aborted || gen !== genRef.current) return
            setLectureSessions(cohortRes.items.filter((s) => !s.byAppointment))
            setLectureSourceMode('cohort-fallback')
            setLecturesTruncated(cohortRes.truncated)
            return
          }

          setLectureSessions([])
          setLectureSourceMode('none')
          setLecturesTruncated(mineRes.truncated)
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return
          if (!signal?.aborted && gen === genRef.current) {
            setLectureSessions([])
            setLecturesError(extractErrorMessage(err, 'Could not load your lecture timetable.'))
          }
        }
      }

      const loadGroups = async () => {
        try {
          const mine = await listMyStudyGroups(signal)
          if (signal?.aborted || gen !== genRef.current) return
          setStudyGroups(mine.filter((g) => g.is_member || g.is_organizer))
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return
          if (!signal?.aborted && gen === genRef.current) {
            setStudyGroups([])
            setGroupsError(extractErrorMessage(err, 'Could not load your study groups.'))
          }
        }
      }

      await Promise.all([loadLectures(), loadGroups()])
      if (!signal?.aborted && gen === genRef.current) {
        setLoading(false)
      }
    },
    [userId],
  )

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [load])

  return {
    meta,
    term: meta?.term ?? null,
    savedCohort,
    lectureSessions,
    ambiguousCourses,
    lectureSourceMode,
    studyGroups,
    lecturesTruncated,
    loading,
    lecturesError,
    groupsError,
    reload: () => {
      load()
    },
  }
}
