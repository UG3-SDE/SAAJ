import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, CalendarClock, Check, Clock, Sparkles, Users, X } from 'lucide-react'
import { Field, Notice, btnCls, inputCls } from '../ui'
import { extractErrorMessage } from '../../lib/api'
import ModalPortal, { useModalAccessibility } from '../ModalPortal'
import {
  fetchAllSchedules,
  findFreeStudySlots,
  type FreeStudySlot,
  type LectureSession,
  type ScheduleMeta,
} from '../../lib/schedules'
import { studyGroupSchema } from '../../lib/schemas'
import { createStudyGroup, listStudyGroups, type StudyGroup } from '../../lib/studyGroups'
import { baghdadInputToIso, formatBaghdad } from '../../lib/time'

interface PlanStudyGroupModalProps {
  open: boolean
  onClose: () => void
  meta: ScheduleMeta
  initialDepartment: string
  initialLevel: string
  initialMajor: string
  initialMeetingAt?: string
  initialLocation?: string
}

interface ModuleOption {
  key: string
  code: string
  name: string
  label: string
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function matchesCourse(group: StudyGroup, mod: ModuleOption): boolean {
  const hay = `${group.topic} ${group.title}`.trim()
  const code = mod.code.trim()
  if (code && code.toLowerCase() !== 'tba') {
    const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(code)}($|[^a-z0-9])`, 'i')
    if (pattern.test(hay)) return true
  }
  const name = mod.name.trim().toLowerCase()
  if (name.length >= 6 && hay.toLowerCase().includes(name)) return true
  return false
}

export default function PlanStudyGroupModal({
  open,
  onClose,
  meta,
  initialDepartment,
  initialLevel,
  initialMajor,
  initialMeetingAt = '',
  initialLocation = '',
}: PlanStudyGroupModalProps) {
  const navigate = useNavigate()
  const dialogRef = useRef<HTMLDivElement>(null)
  const deptSelectRef = useRef<HTMLSelectElement>(null)

  useModalAccessibility({
    open,
    onClose,
    containerRef: dialogRef,
    initialFocusRef: deptSelectRef,
  })

  const [department, setDepartment] = useState(initialDepartment)
  const [level, setLevel] = useState(initialLevel)
  const [major, setMajor] = useState(initialMajor)
  const [selectedModuleKey, setSelectedModuleKey] = useState('')

  const [sectionSessions, setSectionSessions] = useState<LectureSession[]>([])
  const [sectionTruncated, setSectionTruncated] = useState(false)
  const [loadingSection, setLoadingSection] = useState(false)
  const [sectionError, setSectionError] = useState('')
  const [allGroups, setAllGroups] = useState<StudyGroup[]>([])
  const [loadingGroups, setLoadingGroups] = useState(false)
  const [groupsError, setGroupsError] = useState('')

  const [title, setTitle] = useState('')
  const [meetingAt, setMeetingAt] = useState('')
  const [selectedSlotId, setSelectedSlotId] = useState('')
  const [location, setLocation] = useState('')
  const [capacity, setCapacity] = useState('6')
  const [description, setDescription] = useState('')

  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  // Reset form state when modal opens
  useEffect(() => {
    if (open) {
      setDepartment(initialDepartment)
      setLevel(initialLevel)
      setMajor(initialMajor)
      setSelectedModuleKey('')
      setTitle('')
      setMeetingAt(initialMeetingAt)
      setSelectedSlotId('')
      setLocation(initialLocation)
      setCapacity('6')
      setDescription('')
      setErrors({})
      setFormError('')
      setSectionError('')
      setSectionTruncated(false)
      setGroupsError('')
    }
  }, [open, initialDepartment, initialLevel, initialMajor, initialMeetingAt, initialLocation])

  // Load existing study groups once when opened; surface failures instead of pretending none exist
  const loadExistingGroups = () => {
    setLoadingGroups(true)
    setGroupsError('')
    return listStudyGroups()
      .then((groups) => {
        setAllGroups(groups)
      })
      .catch((err) => {
        setAllGroups([])
        setGroupsError(
          extractErrorMessage(
            err,
            'Existing study groups could not be loaded. Duplicate-group checks and personal commitment filtering are unavailable right now.',
          ),
        )
      })
      .finally(() => {
        setLoadingGroups(false)
      })
  }

  useEffect(() => {
    if (!open) return
    let active = true
    setLoadingGroups(true)
    setGroupsError('')
    listStudyGroups()
      .then((groups) => {
        if (active) setAllGroups(groups)
      })
      .catch((err) => {
        if (active) {
          setAllGroups([])
          setGroupsError(
            extractErrorMessage(
              err,
              'Existing study groups could not be loaded. Duplicate-group checks and personal commitment filtering are unavailable right now.',
            ),
          )
        }
      })
      .finally(() => {
        if (active) setLoadingGroups(false)
      })
    return () => {
      active = false
    }
  }, [open])

  // Fetch complete cohort timetable (multi-page) whenever department/level/major changes
  useEffect(() => {
    if (!open || !department) {
      setSectionSessions([])
      setSectionTruncated(false)
      setSectionError('')
      return
    }
    const controller = new AbortController()
    setLoadingSection(true)
    setSectionError('')
    setSectionTruncated(false)
    fetchAllSchedules({ department, level, major }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setSectionSessions(res.items)
          setSectionTruncated(res.truncated)
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (!controller.signal.aborted) {
          setSectionSessions([])
          setSectionTruncated(false)
          setSectionError(extractErrorMessage(err, 'Could not load timetable for this section.'))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingSection(false)
      })
    return () => controller.abort()
  }, [open, department, level, major])

  const selectedDeptObj = useMemo(
    () => meta.departments.find((d) => d.code === department) ?? null,
    [meta, department],
  )
  const levelOptions = selectedDeptObj?.levels ?? []
  const selectedLevelObj = useMemo(
    () => levelOptions.find((l) => l.level === level) ?? null,
    [levelOptions, level],
  )
  const majorOptions = selectedLevelObj?.majors ?? []

  const moduleOptions = useMemo<ModuleOption[]>(() => {
    const map = new Map<string, ModuleOption>()
    for (const s of sectionSessions) {
      const key = s.moduleCode ? `${s.moduleCode}::${s.moduleName}` : s.moduleName
      if (!map.has(key)) {
        map.set(key, {
          key,
          code: s.moduleCode,
          name: s.moduleName,
          label: s.moduleCode ? `${s.moduleCode} — ${s.moduleName}` : s.moduleName,
        })
      }
    }
    return [...map.values()].sort((a, b) => a.label.localeCompare(b.label))
  }, [sectionSessions])

  const selectedModule = useMemo(
    () => moduleOptions.find((m) => m.key === selectedModuleKey) ?? null,
    [moduleOptions, selectedModuleKey],
  )

  const myCommitments = useMemo(() => {
    const now = Date.now()
    return allGroups
      .filter(
        (g) =>
          g.status === 'scheduled' &&
          (g.is_member || g.is_organizer) &&
          Date.parse(g.meeting_at) > now,
      )
      .map((g) => ({ meetingAt: g.meeting_at, durationMinutes: 60 }))
  }, [allGroups])

  const freeSlots = useMemo<FreeStudySlot[]>(() => {
    if (!department || sectionSessions.length === 0 || sectionTruncated) return []
    return findFreeStudySlots(sectionSessions, {
      term: meta.term ?? null,
      existingCommitments: groupsError ? [] : myCommitments,
    })
  }, [department, sectionSessions, sectionTruncated, meta.term, groupsError, myCommitments])

  const matchingGroups = useMemo(() => {
    if (!selectedModule) return []
    const now = Date.now()
    return allGroups
      .filter((g) => Date.parse(g.meeting_at) > now && matchesCourse(g, selectedModule))
      .sort((a, b) => Date.parse(a.meeting_at) - Date.parse(b.meeting_at))
  }, [allGroups, selectedModule])

  if (!open) return null

  function clearStaleDependentSelections() {
    setSelectedModuleKey('')
    setSelectedSlotId('')
    setMeetingAt('')
    setTitle('')
    setErrors((prev) => ({ ...prev, module: '', title: '', meetingAt: '' }))
  }

  function handleDepartmentChange(next: string) {
    setDepartment(next)
    setLevel('')
    setMajor('')
    clearStaleDependentSelections()
  }

  function handleLevelChange(next: string) {
    setLevel(next)
    setMajor('')
    clearStaleDependentSelections()
  }

  function handleMajorChange(next: string) {
    setMajor(next)
    clearStaleDependentSelections()
  }

  function handleModuleChange(nextKey: string) {
    setSelectedModuleKey(nextKey)
    const mod = moduleOptions.find((m) => m.key === nextKey)
    if (mod) {
      const suggested =
        mod.code && mod.code !== 'TBA' ? `${mod.code} Study Session` : `${mod.name} Study Session`
      setTitle(suggested.slice(0, 120))
    } else {
      setTitle('')
    }
  }

  function handlePickSlot(slot: FreeStudySlot) {
    setSelectedSlotId(slot.id)
    setMeetingAt(slot.datetimeLocal)
    setErrors((prev) => ({ ...prev, meetingAt: '' }))
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()

    const topic = selectedModule
      ? (selectedModule.code && selectedModule.code !== 'TBA'
          ? `${selectedModule.code} ${selectedModule.name}`
          : selectedModule.name
        ).slice(0, 80)
      : ''

    if (!topic) {
      setErrors({ module: 'Please select a department and course first.' })
      return
    }

    const parsed = studyGroupSchema.safeParse({
      title,
      topic,
      description,
      meetingAt,
      location,
      capacity,
      clubId: null,
    })

    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        fieldErrors[String(issue.path[0])] ??= issue.message
      }
      setErrors(fieldErrors)
      return
    }

    const meetingIso = baghdadInputToIso(parsed.data.meetingAt)
    const meetingMs = Date.parse(meetingIso)
    if (Number.isNaN(meetingMs) || meetingMs <= Date.now()) {
      setErrors({ meetingAt: 'Please choose a future meeting date and time.' })
      return
    }

    setErrors({})
    setFormError('')
    setBusy(true)

    try {
      const newGroupId = await createStudyGroup({
        title: parsed.data.title,
        topic: parsed.data.topic,
        description: parsed.data.description,
        meetingAt: meetingIso,
        location: parsed.data.location,
        capacity: parsed.data.capacity,
        clubId: null,
      })
      onClose()
      navigate(`/study-groups/${newGroupId}`)
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Failed to create study group. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <ModalPortal open={open}>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/65 p-4 backdrop-blur-md"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose()
        }}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="plan-study-group-title"
          className="glass-modal-light flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl"
        >
        <header className="flex items-start justify-between gap-4 bg-navy-900 px-6 py-5 text-white">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-blue-100">
              <Sparkles size={12} />
              Timetable-aware planner
            </div>
            <h2 id="plan-study-group-title" className="mt-2 text-xl font-bold tracking-tight">
              Plan a Study Group
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Select any department, section, and course to spot existing groups or schedule in a
              timetable-based gap between lectures.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close planner"
            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-300 transition hover:bg-white/15 hover:text-white"
          >
            <X size={18} />
          </button>
        </header>

        <form onSubmit={handleSubmit} noValidate className="flex-1 overflow-y-auto p-6">
          {formError && <Notice kind="error">{formError}</Notice>}
          {sectionError && <Notice kind="error">{sectionError}</Notice>}
          {groupsError && (
            <div
              role="alert"
              className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
            >
              <span>
                <strong>Study-group data unavailable:</strong> {groupsError}
              </span>
              <button
                type="button"
                disabled={loadingGroups}
                onClick={() => loadExistingGroups()}
                className="cursor-pointer font-semibold text-amber-900 underline disabled:opacity-60"
              >
                {loadingGroups ? 'Retrying…' : 'Retry'}
              </button>
            </div>
          )}

          {/* Step 1: Section & Course */}
          <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-navy-900">
              1. Cohort &amp; Course
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="plan-dept" className="block text-xs font-semibold text-slate-700">
                  Department
                </label>
                <select
                  ref={deptSelectRef}
                  id="plan-dept"
                  value={department}
                  onChange={(e) => handleDepartmentChange(e.target.value)}
                  className={inputCls}
                >
                  <option value="">Select department</option>
                  {meta.departments.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="plan-level" className="block text-xs font-semibold text-slate-700">
                  Academic Level
                </label>
                <select
                  id="plan-level"
                  value={level}
                  onChange={(e) => handleLevelChange(e.target.value)}
                  disabled={!department}
                  className={`${inputCls} disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400`}
                >
                  <option value="">{department ? 'All Levels' : 'Select department'}</option>
                  {levelOptions.map((l) => (
                    <option key={l.level} value={l.level}>
                      {l.level}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="plan-major" className="block text-xs font-semibold text-slate-700">
                  Major / Section
                </label>
                <select
                  id="plan-major"
                  value={major}
                  onChange={(e) => handleMajorChange(e.target.value)}
                  disabled={!level}
                  className={`${inputCls} disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400`}
                >
                  <option value="">{level ? 'All Sections' : 'Select level'}</option>
                  {majorOptions.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-3">
              <label htmlFor="plan-module" className="block text-xs font-semibold text-slate-700">
                Course / Module
              </label>
              <select
                id="plan-module"
                value={selectedModuleKey}
                onChange={(e) => {
                  handleModuleChange(e.target.value)
                  setErrors((prev) => ({ ...prev, module: '' }))
                }}
                disabled={!department || loadingSection || moduleOptions.length === 0}
                aria-invalid={!!errors.module}
                className={`${inputCls} disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400`}
              >
                <option value="">
                  {!department
                    ? 'Select a department first'
                    : loadingSection
                      ? 'Loading courses…'
                      : `Choose a course (${moduleOptions.length} available)`}
                </option>
                {moduleOptions.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
              {errors.module && (
                <p role="alert" className="mt-1 text-xs font-medium text-red-600">
                  {errors.module}
                </p>
              )}
            </div>
          </div>

          {/* Existing Study Groups Match */}
          {matchingGroups.length > 0 && (
            <div className="mt-4 rounded-2xl border border-brand-200 bg-brand-50/70 p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-brand-800">
                <Users size={15} />
                <span>
                  {matchingGroups.length === 1
                    ? 'A study group already exists for this course!'
                    : `${matchingGroups.length} study groups already exist for this course!`}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">
                Join an existing session below, or continue creating a new group if you prefer a
                different time.
              </p>
              <ul className="mt-2.5 space-y-2">
                {matchingGroups.slice(0, 3).map((g) => {
                  const isCancelled = g.status !== 'scheduled'
                  const isJoined = g.is_member || g.is_organizer
                  const isFull = g.member_count >= g.capacity
                  const badge = isCancelled
                    ? { label: 'Cancelled', cls: 'bg-slate-200 text-slate-700' }
                    : isJoined
                      ? { label: 'Joined', cls: 'bg-emerald-100 text-emerald-800' }
                      : isFull
                        ? { label: 'Full', cls: 'bg-amber-100 text-amber-800' }
                        : { label: 'Open', cls: 'bg-brand-100 text-brand-800' }
                  return (
                    <li
                      key={g.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-200/80 bg-white px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="font-semibold text-navy-900">{g.title}</p>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>
                        <p className="text-slate-600">
                          {formatBaghdad(g.meeting_at)} · {g.location} · {g.member_count}/{g.capacity}{' '}
                          seats
                        </p>
                      </div>
                      <Link
                        to={`/study-groups/${g.id}`}
                        onClick={onClose}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                      >
                        {isJoined ? 'Open' : isFull || isCancelled ? 'View' : 'View & Join'}
                        <ArrowRight size={13} />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}

          {/* Suggested Timetable-Based Free Slots */}
          {department && (
            <div className="mt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-navy-900">
                  <CalendarClock size={14} className="text-brand-600" />
                  2. Timetable-Based Free Slots (Asia/Baghdad)
                </p>
                <span className="text-[11px] text-slate-500">
                  {!major && level
                    ? 'Pick a section above for exact gaps'
                    : 'Participants’ personal commitments may vary'}
                </span>
              </div>

              {loadingSection ? (
                <p className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                  Calculating open gaps from complete section timetable…
                </p>
              ) : sectionTruncated ? (
                <p
                  role="alert"
                  className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900"
                >
                  Timetable data for this broad selection was truncated, so automatic free-slot
                  suggestions are paused. Narrow to a specific level and section above.
                </p>
              ) : freeSlots.length === 0 ? (
                <p className="mt-2 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                  No open gaps detected for this filter — narrow to a specific section or choose any
                  date &amp; time below.
                </p>
              ) : (
                <>
                  {groupsError && (
                    <p className="mt-1.5 text-[11px] font-medium text-amber-800">
                      Note: Suggestions are based on lectures only — your existing study-group
                      commitments could not be checked.
                    </p>
                  )}
                  <div
                    className="mt-2 grid gap-2 sm:grid-cols-2"
                    role="group"
                    aria-label="Suggested free time slots"
                  >
                    {freeSlots.map((slot) => {
                      const active = selectedSlotId === slot.id
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => handlePickSlot(slot)}
                          className={`flex cursor-pointer flex-col items-start rounded-xl border p-2.5 text-left transition ${
                            active
                              ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600'
                              : 'border-slate-200 bg-white hover:border-brand-300 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-navy-900">
                              <Clock size={12} className="text-brand-600" />
                              {slot.day}, {slot.dateLabel} · {slot.startTime}–{slot.endTime}
                            </span>
                            {active && (
                              <span className="inline-flex items-center rounded-full bg-brand-600 p-0.5 text-white">
                                <Check size={11} />
                              </span>
                            )}
                          </div>
                          <span className="mt-1 text-[11px] text-slate-600">{slot.context}</span>
                        </button>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Step 3: Group Details */}
          <div className="mt-5 border-t border-slate-100 pt-4">
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-navy-900">
              3. Session Details
            </p>

            <Field id="plan-title" label="Group Title" error={errors.title}>
              <input
                id="plan-title"
                name="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. CSE102 Midterm Review"
                maxLength={120}
                className={inputCls}
                aria-invalid={!!errors.title}
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id="plan-meetingAt"
                label="Meeting Date & Time (Asia/Baghdad)"
                error={errors.meetingAt}
              >
                <input
                  id="plan-meetingAt"
                  name="meetingAt"
                  type="datetime-local"
                  value={meetingAt}
                  onChange={(e) => {
                    setMeetingAt(e.target.value)
                    setSelectedSlotId('')
                  }}
                  className={inputCls}
                  aria-invalid={!!errors.meetingAt}
                />
              </Field>

              <Field id="plan-capacity" label="Max Capacity (2 – 100)" error={errors.capacity}>
                <input
                  id="plan-capacity"
                  name="capacity"
                  type="number"
                  min={2}
                  max={100}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  className={inputCls}
                  aria-invalid={!!errors.capacity}
                />
              </Field>
            </div>

            <Field id="plan-location" label="Location (Room or Online link)" error={errors.location}>
              <input
                id="plan-location"
                name="location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Library Room 204, F14, or Google Meet link"
                maxLength={120}
                className={inputCls}
                aria-invalid={!!errors.location}
              />
            </Field>

            <Field id="plan-description" label="Study Agenda (Optional)" error={errors.description}>
              <textarea
                id="plan-description"
                name="description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What topics or exercises will you cover?"
                maxLength={2000}
                className={inputCls}
                aria-invalid={!!errors.description}
              />
            </Field>
          </div>

          <div className="mt-5 flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              Cancel
            </button>
            <button type="submit" disabled={busy || loadingSection} className={btnCls}>
              {busy ? 'Creating…' : 'Create Study Group'}
            </button>
          </div>
        </form>
      </div>
      </div>
    </ModalPortal>
  )
}
