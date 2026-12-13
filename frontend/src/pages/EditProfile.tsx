import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Plus, X } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { saveMyProfile, useMyProfile } from '../lib/profile'
import {
  MAX_COURSES,
  MAX_COURSE_LENGTH,
  MAX_DISPLAY_NAME_LENGTH,
  MAX_INTERESTS,
  MAX_INTEREST_LENGTH,
  MAX_STUDY_YEAR,
  courseEntrySchema,
  hasCaseInsensitiveDuplicate,
  interestEntrySchema,
  profileSchema,
} from '../lib/schemas'
import { Loading } from '../components/ProtectedRoute'
import { Field, Notice, btnCls, inputCls, secondaryBtnCls } from '../components/ui'

interface TagEditorProps {
  id: string
  label: string
  hint: string
  placeholder: string
  addButtonLabel: string
  removeLabelPrefix: string
  items: string[]
  draft: string
  onDraftChange: (value: string) => void
  maxItems: number
  maxLength: number
  error?: string
  onAdd: () => void
  onRemove: (index: number) => void
  disabled?: boolean
}

function TagListEditor({
  id,
  label,
  hint,
  placeholder,
  addButtonLabel,
  removeLabelPrefix,
  items,
  draft,
  onDraftChange,
  maxItems,
  maxLength,
  error,
  onAdd,
  onRemove,
  disabled,
}: TagEditorProps) {
  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault()
      onAdd()
    }
  }

  return (
    <div className="mb-5">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-xs font-medium text-slate-700">
          {label}
        </label>
        <span className="text-[11px] text-slate-500">
          {items.length} / {maxItems}
        </span>
      </div>
      <p id={`${id}-hint`} className="mb-2 text-xs text-slate-500">
        {hint}
      </p>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={id}
          type="text"
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          maxLength={maxLength}
          disabled={disabled}
          className={inputCls}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error ${id}-hint` : `${id}-hint`}
        />
        <button
          type="button"
          onClick={onAdd}
          disabled={disabled || items.length >= maxItems}
          className={`${secondaryBtnCls} shrink-0 py-2`}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {addButtonLabel}
        </button>
      </div>

      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-xs font-medium text-red-600">
          {error}
        </p>
      )}

      {items.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label={`Added ${label.toLowerCase()}`}>
          {items.map((item, idx) => (
            <li
              key={`${item}-${idx}`}
              className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 py-1 pl-3 pr-1.5 text-xs font-medium text-slate-800"
            >
              <span className="truncate">{item}</span>
              <button
                type="button"
                onClick={() => onRemove(idx)}
                disabled={disabled}
                aria-label={`${removeLabelPrefix} ${item}`}
                className="inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-200 hover:text-slate-900 focus-visible:outline-2"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2.5 text-xs text-slate-500">None added yet.</p>
      )}
    </div>
  )
}

export default function EditProfile() {
  const { user, refreshSession } = useAuth()
  const nav = useNavigate()
  const { profile, departments, loading, error, reload } = useMyProfile(user!.id)

  const [initializedFor, setInitializedFor] = useState<string | null>(null)
  const [displayName, setDisplayName] = useState('')
  const [department, setDepartment] = useState('Undeclared')
  const [year, setYear] = useState('1')
  const [courses, setCourses] = useState<string[]>([])
  const [interests, setInterests] = useState<string[]>([])
  const [courseDraft, setCourseDraft] = useState('')
  const [interestDraft, setInterestDraft] = useState('')

  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (profile && initializedFor !== profile.id) {
      setDisplayName(profile.display_name)
      setDepartment(profile.department_name || 'Undeclared')
      setYear(profile.year_of_study !== null ? String(profile.year_of_study) : '1')
      setCourses(profile.courses)
      setInterests(profile.interests)
      setInitializedFor(profile.id)
    }
  }, [profile, initializedFor])

  function clearFieldError(key: string) {
    setErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  function addCourse() {
    if (!courseDraft.trim()) {
      setErrors((prev) => ({ ...prev, courses: 'Enter a course name before adding' }))
      return
    }
    if (courses.length >= MAX_COURSES) {
      setErrors((prev) => ({ ...prev, courses: `You can add at most ${MAX_COURSES} courses` }))
      return
    }
    const parsed = courseEntrySchema.safeParse(courseDraft)
    if (!parsed.success) {
      setErrors((prev) => ({ ...prev, courses: parsed.error.issues[0]?.message ?? 'Invalid course' }))
      return
    }
    if (hasCaseInsensitiveDuplicate(courses, parsed.data)) {
      setErrors((prev) => ({ ...prev, courses: 'This course is already on your profile' }))
      return
    }
    setCourses((prev) => [...prev, parsed.data])
    setCourseDraft('')
    clearFieldError('courses')
  }

  function addInterest() {
    if (!interestDraft.trim()) {
      setErrors((prev) => ({ ...prev, interests: 'Enter an interest before adding' }))
      return
    }
    if (interests.length >= MAX_INTERESTS) {
      setErrors((prev) => ({ ...prev, interests: `You can add at most ${MAX_INTERESTS} interests` }))
      return
    }
    const parsed = interestEntrySchema.safeParse(interestDraft)
    if (!parsed.success) {
      setErrors((prev) => ({
        ...prev,
        interests: parsed.error.issues[0]?.message ?? 'Invalid interest',
      }))
      return
    }
    if (hasCaseInsensitiveDuplicate(interests, parsed.data)) {
      setErrors((prev) => ({ ...prev, interests: 'This interest is already on your profile' }))
      return
    }
    setInterests((prev) => [...prev, parsed.data])
    setInterestDraft('')
    clearFieldError('interests')
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return

    let nextCourses = courses
    let nextInterests = interests
    const draftErrors: Record<string, string> = {}

    if (courseDraft.trim()) {
      const cParsed = courseEntrySchema.safeParse(courseDraft)
      if (!cParsed.success) {
        draftErrors.courses = cParsed.error.issues[0]?.message ?? 'Invalid course'
      } else if (hasCaseInsensitiveDuplicate(nextCourses, cParsed.data)) {
        draftErrors.courses = 'This course is already on your profile'
      } else if (nextCourses.length >= MAX_COURSES) {
        draftErrors.courses = `You can add at most ${MAX_COURSES} courses`
      } else {
        nextCourses = [...nextCourses, cParsed.data]
      }
    }

    if (interestDraft.trim()) {
      const iParsed = interestEntrySchema.safeParse(interestDraft)
      if (!iParsed.success) {
        draftErrors.interests = iParsed.error.issues[0]?.message ?? 'Invalid interest'
      } else if (hasCaseInsensitiveDuplicate(nextInterests, iParsed.data)) {
        draftErrors.interests = 'This interest is already on your profile'
      } else if (nextInterests.length >= MAX_INTERESTS) {
        draftErrors.interests = `You can add at most ${MAX_INTERESTS} interests`
      } else {
        nextInterests = [...nextInterests, iParsed.data]
      }
    }

    const parsed = profileSchema.safeParse({
      displayName,
      department,
      yearOfStudy: Number(year),
      courses: nextCourses,
      interests: nextInterests,
    })

    if (!parsed.success || Object.keys(draftErrors).length > 0) {
      const out: Record<string, string> = { ...draftErrors }
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          out[String(issue.path[0])] ??= issue.message
        }
      }
      setErrors(out)
      return
    }

    setErrors({})
    setFormError('')
    setBusy(true)
    try {
      await saveMyProfile(parsed.data)
      await refreshSession()
      setCourses(nextCourses)
      setInterests(nextInterests)
      setCourseDraft('')
      setInterestDraft('')
      nav('/account', { state: { saved: true } })
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Could not save your profile. Please try again.',
      )
    } finally {
      setBusy(false)
    }
  }

  if (loading || (!error && profile && initializedFor !== profile.id)) return <Loading label="Loading your profile…" />
  if (error) {
    return (
      <div className="max-w-2xl">
        <Notice kind="error">{error}</Notice>
        <button className={btnCls} onClick={reload}>
          Try again
        </button>
      </div>
    )
  }
  if (!profile) return <Notice kind="error">No profile was found for this account.</Notice>

  const yearOptions = Array.from({ length: MAX_STUDY_YEAR }, (_, i) => i + 1)

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold text-navy-950">Edit profile</h1>
      <p className="mt-1 mb-5 text-sm text-slate-600">
        Update your student profile. The department list is demonstration data, not an official UKH
        catalogue.
      </p>

      {formError && <Notice kind="error">{formError}</Notice>}

      <form
        onSubmit={onSubmit}
        noValidate
        className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6"
      >
        <Field id="displayName" label="Display name" error={errors.displayName}>
          <input
            id="displayName"
            name="displayName"
            value={displayName}
            onChange={(e) => {
              setDisplayName(e.target.value)
              clearFieldError('displayName')
            }}
            maxLength={MAX_DISPLAY_NAME_LENGTH}
            disabled={busy}
            className={inputCls}
            aria-invalid={!!errors.displayName}
            aria-describedby={errors.displayName ? 'displayName-error' : undefined}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="department" label="Department" error={errors.department}>
            <select
              id="department"
              name="department"
              value={department}
              onChange={(e) => {
                setDepartment(e.target.value)
                clearFieldError('department')
              }}
              disabled={busy}
              className={inputCls}
              aria-invalid={!!errors.department}
              aria-describedby={errors.department ? 'department-error' : undefined}
            >
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </Field>

          <Field id="year" label="Academic year" error={errors.yearOfStudy}>
            <select
              id="year"
              name="year"
              value={year}
              onChange={(e) => {
                setYear(e.target.value)
                clearFieldError('yearOfStudy')
              }}
              disabled={busy}
              className={inputCls}
              aria-invalid={!!errors.yearOfStudy}
              aria-describedby={errors.yearOfStudy ? 'year-error' : undefined}
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  Year {y}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <hr className="my-5 border-slate-100" />

        <TagListEditor
          id="course-input"
          label="Courses"
          hint="Add courses you are currently taking (press Enter or select Add course)."
          placeholder="e.g. CSE301 Software Engineering"
          addButtonLabel="Add course"
          removeLabelPrefix="Remove course"
          items={courses}
          draft={courseDraft}
          onDraftChange={(val) => {
            setCourseDraft(val)
            clearFieldError('courses')
          }}
          maxItems={MAX_COURSES}
          maxLength={MAX_COURSE_LENGTH}
          error={errors.courses}
          onAdd={addCourse}
          onRemove={(idx) => setCourses((prev) => prev.filter((_, i) => i !== idx))}
          disabled={busy}
        />

        <TagListEditor
          id="interest-input"
          label="Interests"
          hint="Share academic or campus interests so classmates can connect with you."
          placeholder="e.g. Robotics, Cinematography, Football"
          addButtonLabel="Add interest"
          removeLabelPrefix="Remove interest"
          items={interests}
          draft={interestDraft}
          onDraftChange={(val) => {
            setInterestDraft(val)
            clearFieldError('interests')
          }}
          maxItems={MAX_INTERESTS}
          maxLength={MAX_INTEREST_LENGTH}
          error={errors.interests}
          onAdd={addInterest}
          onRemove={(idx) => setInterests((prev) => prev.filter((_, i) => i !== idx))}
          disabled={busy}
        />

        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
          <button type="submit" className={btnCls} disabled={busy}>
            {busy ? 'Saving changes…' : 'Save changes'}
          </button>
          <Link to="/account" className={secondaryBtnCls}>
            Cancel
          </Link>
        </div>
      </form>
    </div>
  )
}
