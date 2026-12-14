import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Loading } from '../components/ProtectedRoute'
import { JoinLeaveButton, StatusBadge } from '../components/clubs'
import { Field, Notice, btnCls, inputCls } from '../components/ui'
import {
  createAnnouncement,
  deleteAnnouncement,
  errorMessage,
  fetchAnnouncements,
  fetchLeaders,
  updateAnnouncement,
  updateDescription,
  type Announcement,
  type Club,
  type Person,
} from '../lib/clubs'
import { announcementSchema, clubDescriptionSchema } from '../lib/schemas'
import { formatBaghdad } from '../lib/time'
import { useAuth } from '../lib/auth'
import { useClubs } from '../lib/useClubs'
import { listStudyGroups, type StudyGroup } from '../lib/studyGroups'
import { GroupCard } from '../components/studyGroups'

const secondaryBtn =
  'rounded-md border border-slate-400 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-100 disabled:opacity-60 cursor-pointer'

function firstErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {}
  for (const i of issues) out[String(i.path[0])] ??= i.message
  return out
}

/** Announcement text is plain text: React escapes it, and whitespace-pre-wrap keeps line breaks. */
function AnnouncementItem({
  a,
  canManage,
  onChanged,
}: {
  a: Announcement
  canManage: boolean
  onChanged: () => void
}) {
  const [mode, setMode] = useState<'view' | 'edit' | 'confirm'>('view')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const parsed = announcementSchema.safeParse({
      title: fd.get('title'),
      body: fd.get('body'),
    })
    if (!parsed.success) return setErrors(firstErrors(parsed.error.issues))
    setErrors({})
    setError('')
    setBusy(true)
    try {
      await updateAnnouncement(a.id, parsed.data.title, parsed.data.body)
      setMode('view')
      onChanged()
    } catch {
      setError('Could not save. You may no longer have permission.')
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    setError('')
    try {
      await deleteAnnouncement(a.id)
      onChanged()
    } catch {
      setError('Could not delete. You may no longer have permission.')
      setBusy(false)
    }
  }

  if (mode === 'edit') {
    return (
      <li className="rounded-lg border border-slate-200 bg-white p-4">
        {error && <Notice kind="error">{error}</Notice>}
        <form onSubmit={save} noValidate>
          <Field id={`t-${a.id}`} label="Title" error={errors.title}>
            <input
              id={`t-${a.id}`}
              name="title"
              defaultValue={a.title}
              maxLength={120}
              className={inputCls}
              aria-invalid={!!errors.title}
            />
          </Field>
          <Field id={`b-${a.id}`} label="Text" error={errors.body}>
            <textarea
              id={`b-${a.id}`}
              name="body"
              rows={4}
              defaultValue={a.body}
              className={inputCls}
              aria-invalid={!!errors.body}
            />
          </Field>
          <div className="flex gap-2">
            <button className={btnCls} disabled={busy}>
              {busy ? 'Saving…' : 'Save changes'}
            </button>
            <button type="button" className={secondaryBtn} onClick={() => setMode('view')}>
              Cancel
            </button>
          </div>
        </form>
      </li>
    )
  }

  const authorName = a.profiles?.display_name ?? 'A leader'

  return (
    <li className="rounded-lg border border-slate-200 bg-white p-4">
      <h3 className="font-semibold">{a.title}</h3>
      <p className="mt-1 text-xs text-slate-600">
        {a.author_id ? (
          <Link
            to={`/profiles/${a.author_id}`}
            className="font-medium text-slate-700 hover:text-brand-700 hover:underline"
          >
            {authorName}
          </Link>
        ) : (
          authorName
        )}{' '}
        · {formatBaghdad(a.created_at)}
        {a.updated_at !== a.created_at && ' · edited'}
      </p>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm">{a.body}</p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          Error: {error}
        </p>
      )}
      {canManage && mode === 'view' && (
        <div className="mt-3 flex gap-2">
          <button
            className={secondaryBtn}
            onClick={() => setMode('edit')}
            aria-label={`Edit announcement: ${a.title}`}
          >
            Edit
          </button>
          <button
            className={secondaryBtn}
            onClick={() => setMode('confirm')}
            aria-label={`Delete announcement: ${a.title}`}
          >
            Delete
          </button>
        </div>
      )}
      {mode === 'confirm' && (
        <div
          role="alertdialog"
          aria-label="Confirm deletion"
          className="mt-3 rounded border border-red-300 bg-red-50 p-3 text-sm"
        >
          <p>Delete this announcement permanently?</p>
          <div className="mt-2 flex gap-2">
            <button
              className="cursor-pointer rounded-md bg-red-700 px-3 py-1.5 font-medium text-white disabled:opacity-60"
              onClick={remove}
              disabled={busy}
            >
              {busy ? 'Deleting…' : 'Yes, delete'}
            </button>
            <button className={secondaryBtn} onClick={() => setMode('view')}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </li>
  )
}

function Announcements({ club }: { club: Club }) {
  const [items, setItems] = useState<Announcement[] | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    fetchAnnouncements(club.id)
      .then(setItems)
      .catch(() => setError('Could not load announcements.'))
  }, [club.id])
  useEffect(load, [load])

  return (
    <section aria-labelledby="ann-h" className="mt-8">
      <h2 id="ann-h" className="text-xl font-semibold">
        Announcements
      </h2>
      {error && <Notice kind="error">{error}</Notice>}
      {!items && !error && <Loading label="Loading announcements…" />}
      {items && items.length === 0 && (
        <p className="mt-3 rounded-lg border border-dashed border-slate-300 bg-white p-4 text-sm">
          No announcements yet.{club.is_leader && ' Post the first one below.'}
        </p>
      )}
      {items && items.length > 0 && (
        <ul className="mt-3 space-y-3">
          {items.map((a) => (
            <AnnouncementItem key={a.id} a={a} canManage={club.is_leader} onChanged={load} />
          ))}
        </ul>
      )}
      {club.is_leader && !club.archived_at && (
        <NewAnnouncement clubId={club.id} onPosted={load} />
      )}
    </section>
  )
}

function NewAnnouncement({ clubId, onPosted }: { clubId: string; onPosted: () => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [ok, setOk] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const fd = new FormData(form)
    const parsed = announcementSchema.safeParse({
      title: fd.get('title'),
      body: fd.get('body'),
    })
    if (!parsed.success) return setErrors(firstErrors(parsed.error.issues))
    setErrors({})
    setFormError('')
    setOk(false)
    setBusy(true)
    try {
      await createAnnouncement(clubId, parsed.data.title, parsed.data.body)
      form.reset()
      setOk(true)
      onPosted()
    } catch {
      setFormError('Could not publish. You may not have permission for this club.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mt-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <h3 className="mb-3 font-semibold">Post an announcement (plain text)</h3>
      {formError && <Notice kind="error">{formError}</Notice>}
      {ok && <Notice kind="success">Announcement published.</Notice>}
      <Field id="a-title" label="Title" error={errors.title}>
        <input
          id="a-title"
          name="title"
          maxLength={120}
          className={inputCls}
          aria-invalid={!!errors.title}
        />
      </Field>
      <Field id="a-body" label="Text" error={errors.body}>
        <textarea
          id="a-body"
          name="body"
          rows={4}
          className={inputCls}
          aria-invalid={!!errors.body}
        />
      </Field>
      <button className={btnCls} disabled={busy}>
        {busy ? 'Publishing…' : 'Publish'}
      </button>
    </form>
  )
}

function EditDescription({ club, onSaved }: { club: Club; onSaved: () => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [ok, setOk] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const parsed = clubDescriptionSchema.safeParse({
      short: fd.get('short'),
      description: fd.get('description'),
    })
    if (!parsed.success) return setErrors(firstErrors(parsed.error.issues))
    setErrors({})
    setFormError('')
    setOk(false)
    setBusy(true)
    try {
      await updateDescription(club.id, parsed.data.short, parsed.data.description)
      setOk(true)
      onSaved()
    } catch (err) {
      setFormError(errorMessage(err, 'Could not save the description.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mt-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <h3 className="mb-3 font-semibold">Edit club description</h3>
      {formError && <Notice kind="error">{formError}</Notice>}
      {ok && <Notice kind="success">Description saved.</Notice>}
      <Field
        id="short"
        label="Short description (max 160 characters)"
        error={errors.short}
      >
        <input
          id="short"
          name="short"
          defaultValue={club.short_description}
          maxLength={160}
          className={inputCls}
          aria-invalid={!!errors.short}
        />
      </Field>
      <Field
        id="description"
        label="Full description (max 500 characters)"
        error={errors.description}
      >
        <textarea
          id="description"
          name="description"
          rows={5}
          maxLength={500}
          defaultValue={club.description}
          className={inputCls}
          aria-invalid={!!errors.description}
        />
      </Field>
      <button className={btnCls} disabled={busy}>
        {busy ? 'Saving…' : 'Save description'}
      </button>
    </form>
  )
}

export default function ClubDetail() {
  const { id } = useParams()
  const { isAdmin } = useAuth()
  const { clubs, error, reload } = useClubs()
  const [leaders, setLeaders] = useState<Person[]>([])
  const [relatedGroups, setRelatedGroups] = useState<StudyGroup[]>([])

  const loadRelated = useCallback(() => {
    if (id) {
      listStudyGroups()
        .then((groups) => setRelatedGroups(groups.filter((g) => g.club_id === id)))
        .catch(() => setRelatedGroups([]))
    }
  }, [id])

  useEffect(() => {
    if (id)
      fetchLeaders(id)
        .then(setLeaders)
        .catch(() => setLeaders([]))
    loadRelated()
  }, [id, clubs, loadRelated])

  if (error) {
    return (
      <div>
        <Notice kind="error">{error}</Notice>
        <button className={btnCls} onClick={reload}>
          Try again
        </button>
      </div>
    )
  }
  if (!clubs) return <Loading label="Loading club…" />
  const club = clubs.find((c) => c.id === id)
  if (!club) {
    return (
      <div>
        <h1 className="text-2xl font-bold">Club not found</h1>
        <p className="mt-2">
          It may not exist, or it may be archived.{' '}
          <Link to="/clubs" className="underline">
            Back to clubs
          </Link>
        </p>
      </div>
    )
  }

  return (
    <div>
      <Link to="/clubs" className="text-sm underline">
        ← All clubs
      </Link>
      <header className="mt-3 rounded-2xl bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-900">
            {club.category}
          </span>
          <StatusBadge club={club} />
        </div>
        <h1 className="mt-2 text-3xl font-bold text-navy-900">{club.name}</h1>
        <p className="mt-3 whitespace-pre-wrap text-slate-800">
          {club.description || club.short_description || 'No description yet.'}
        </p>
        <p className="mt-3 text-sm text-slate-600">
          {club.member_count} {club.member_count === 1 ? 'member' : 'members'} · Leaders:{' '}
          {leaders.length > 0
            ? leaders.map((l, idx) => (
                <span key={l.user_id}>
                  {idx > 0 && ', '}
                  <Link
                    to={`/profiles/${l.user_id}`}
                    className="font-medium text-brand-700 hover:underline"
                  >
                    {l.display_name}
                  </Link>
                </span>
              ))
            : 'none assigned yet'}
        </p>
        <div className="mt-4">
          <JoinLeaveButton club={club} onChanged={reload} />
        </div>
      </header>

      {club.is_member || isAdmin ? (
        <Announcements club={club} />
      ) : (
        <p className="mt-8 rounded-lg border border-dashed border-slate-300 bg-white p-4 text-sm">
          {club.archived_at
            ? 'This club is archived.'
            : 'Join this club to read its announcements.'}
        </p>
      )}

      {/* Related Study Groups */}
      <section aria-labelledby="related-groups-h" className="mt-8">
        <div className="flex items-center justify-between">
          <h2 id="related-groups-h" className="text-xl font-semibold">
            Study Groups in this Club ({relatedGroups.length})
          </h2>
          {club.is_member && !club.archived_at && (
            <Link
              to="/study-groups/create"
              className="text-xs font-semibold text-brand-600 hover:underline"
            >
              + Start a group for this club
            </Link>
          )}
        </div>
        {relatedGroups.length === 0 ? (
          <p className="mt-3 rounded-lg border border-dashed border-slate-300 bg-white p-4 text-sm text-slate-600">
            No study groups are currently associated with this club.
          </p>
        ) : (
          <ul className="mt-3 grid gap-4 sm:grid-cols-2">
            {relatedGroups.map((g) => (
              <GroupCard
                key={g.id}
                group={g}
                onChanged={() => {
                  reload()
                  loadRelated()
                }}
              />
            ))}
          </ul>
        )}
      </section>

      {club.is_leader && (
        <section aria-labelledby="mgr-h" className="mt-8">
          <h2 id="mgr-h" className="text-xl font-semibold">
            Leader controls
          </h2>
          <EditDescription club={club} onSaved={reload} />
        </section>
      )}
    </div>
  )
}
