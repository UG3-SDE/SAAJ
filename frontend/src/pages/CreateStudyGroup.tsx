import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Field, Notice, btnCls, inputCls } from '../components/ui'
import { listClubs, type Club, errorMessage } from '../lib/clubs'
import { studyGroupSchema } from '../lib/schemas'
import { createStudyGroup } from '../lib/studyGroups'
import { baghdadInputToIso } from '../lib/time'

export default function CreateStudyGroup() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const initialTitle = (searchParams.get('title') ?? '').slice(0, 120)
  const initialTopic = (searchParams.get('topic') ?? '').slice(0, 80)
  const [joinedClubs, setJoinedClubs] = useState<Club[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    listClubs()
      .then((clubs) => setJoinedClubs(clubs.filter((c) => c.is_member && !c.archived_at)))
      .catch(() => setJoinedClubs([]))
  }, [])

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)

    const rawData = {
      title: fd.get('title'),
      topic: fd.get('topic'),
      description: fd.get('description'),
      meetingAt: fd.get('meetingAt'),
      location: fd.get('location'),
      capacity: fd.get('capacity'),
      clubId: fd.get('clubId') ? String(fd.get('clubId')) : null,
    }

    const parsed = studyGroupSchema.safeParse(rawData)
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {}
      for (const issue of parsed.error.issues) {
        fieldErrors[String(issue.path[0])] ??= issue.message
      }
      return setErrors(fieldErrors)
    }

    setErrors({})
    setFormError('')
    setBusy(true)

    try {
      const newGroupId = await createStudyGroup({
        title: parsed.data.title,
        topic: parsed.data.topic,
        description: parsed.data.description,
        meetingAt: baghdadInputToIso(parsed.data.meetingAt),
        location: parsed.data.location,
        capacity: parsed.data.capacity,
        clubId: parsed.data.clubId || null,
      })
      navigate(`/study-groups/${newGroupId}`)
    } catch (err) {
      setFormError(errorMessage(err, 'Failed to create study group. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-6">
        <Link to="/study-groups" className="text-sm font-medium text-brand-600 hover:underline">
          ← Back to study groups
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-navy-900">Create a Study Group</h1>
        <p className="mt-1 text-sm text-slate-600">
          Organize a peer learning session. You will automatically join as the first participant.
        </p>
      </div>

      {formError && <Notice kind="error">{formError}</Notice>}

      <form onSubmit={handleSubmit} noValidate className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <Field id="title" label="Group Title" error={errors.title}>
          <input
            id="title"
            name="title"
            defaultValue={initialTitle}
            placeholder="e.g. Calculus I Midterm Prep"
            maxLength={120}
            className={inputCls}
            aria-invalid={!!errors.title}
          />
        </Field>

        <Field id="topic" label="Course / Subject" error={errors.topic}>
          <input
            id="topic"
            name="topic"
            defaultValue={initialTopic}
            placeholder="e.g. Calculus I or Intro to Programming"
            maxLength={80}
            className={inputCls}
            aria-invalid={!!errors.topic}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="meetingAt" label="Meeting Date & Time (Asia/Baghdad)" error={errors.meetingAt}>
            <input
              id="meetingAt"
              name="meetingAt"
              type="datetime-local"
              className={inputCls}
              aria-invalid={!!errors.meetingAt}
            />
          </Field>

          <Field id="capacity" label="Max Capacity (2 - 100)" error={errors.capacity}>
            <input
              id="capacity"
              name="capacity"
              type="number"
              min={2}
              max={100}
              defaultValue={5}
              className={inputCls}
              aria-invalid={!!errors.capacity}
            />
          </Field>
        </div>

        <Field id="location" label="Location (Room or Online link)" error={errors.location}>
          <input
            id="location"
            name="location"
            placeholder="e.g. Library Room 204 or Google Meet link"
            maxLength={120}
            className={inputCls}
            aria-invalid={!!errors.location}
          />
        </Field>

        <Field id="clubId" label="Link to Club (Optional)">
          <select id="clubId" name="clubId" className={inputCls}>
            <option value="">Independent (No Club Association)</option>
            {joinedClubs.map((club) => (
              <option key={club.id} value={club.id}>
                {club.name} ({club.category})
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-500">
            You must be an active member of a club to create a group under it.
          </p>
        </Field>

        <Field id="description" label="Description / Study Agenda" error={errors.description}>
          <textarea
            id="description"
            name="description"
            rows={4}
            placeholder="What will you cover? What should participants bring?"
            maxLength={2000}
            className={inputCls}
            aria-invalid={!!errors.description}
          />
        </Field>

        <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <Link to="/study-groups" className="text-sm font-medium text-slate-600 hover:underline">
            Cancel
          </Link>
          <button type="submit" disabled={busy} className={btnCls}>
            {busy ? 'Creating…' : 'Create Group'}
          </button>
        </div>
      </form>
    </div>
  )
}

