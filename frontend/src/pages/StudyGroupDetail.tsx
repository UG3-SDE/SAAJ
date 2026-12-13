import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Loading } from '../components/ProtectedRoute'
import { GroupJoinLeaveButton, GroupStatusBadge } from '../components/studyGroups'
import { Field, Notice, btnCls, inputCls } from '../components/ui'
import { errorMessage, type Person } from '../lib/clubs'
import { useAuth } from '../lib/auth'
import {
  cancelStudyGroup,
  fetchGroupParticipants,
  getStudyGroup,
  removeStudyGroupMember,
  updateStudyGroupDetails,
  type StudyGroup,
} from '../lib/studyGroups'
import { baghdadInputToIso, formatBaghdad, isoToBaghdadInput } from '../lib/time'

const secondaryBtn =
  'rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60'

export default function StudyGroupDetail() {
  const { id } = useParams<{ id: string }>()
  const { isAdmin } = useAuth()
  const [group, setGroup] = useState<StudyGroup | null>(null)
  const [participants, setParticipants] = useState<Person[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [editMode, setEditMode] = useState(false)
  const [busy, setBusy] = useState(false)

  const loadData = useCallback(() => {
    if (!id) return
    setLoading(true)
    setError('')
    getStudyGroup(id)
      .then((g) => {
        if (!g) {
          setError('Study group not found.')
          setLoading(false)
          return
        }
        setGroup(g)
        setLoading(false)
        // Load participant list if authorized (member, organizer, or administrator)
        if (g.is_member || g.is_organizer || isAdmin) {
          fetchGroupParticipants(g.id)
            .then(setParticipants)
            .catch(() => setParticipants([]))
        } else {
          setParticipants(null)
        }
      })
      .catch(() => {
        setError('Could not load study group.')
        setLoading(false)
      })
  }, [id, isAdmin])

  useEffect(loadData, [loadData])

  if (loading) return <Loading label="Loading study group details…" />
  if (error || !group) {
    return (
      <div>
        <Notice kind="error">{error || 'Study group not found.'}</Notice>
        <Link to="/study-groups" className="text-sm font-medium text-brand-600 hover:underline">
          ← Back to all study groups
        </Link>
      </div>
    )
  }

  const canManage = group.is_organizer && group.status === 'scheduled'

  async function handleCancelGroup() {
    if (!confirm('Are you sure you want to cancel this study group?')) return
    setBusy(true)
    setActionError('')
    try {
      await cancelStudyGroup(group!.id)
      loadData()
    } catch (err) {
      setActionError(errorMessage(err, 'Failed to cancel the study group.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleRemoveParticipant(userId: string) {
    setBusy(true)
    setActionError('')
    try {
      await removeStudyGroupMember(group!.id, userId)
      loadData()
    } catch (err) {
      setActionError(errorMessage(err, 'Failed to remove participant.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleUpdateDetails(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const title = String(fd.get('title') || '').trim()
    const topic = String(fd.get('topic') || '').trim()
    const description = String(fd.get('description') || '').trim()
    const location = String(fd.get('location') || '').trim()
    const capacity = Number(fd.get('capacity'))
    const meetingAtRaw = String(fd.get('meetingAt') || '')

    if (!title || !topic || !location || isNaN(capacity)) {
      setActionError('Please fill in all required fields.')
      return
    }

    setBusy(true)
    setActionError('')
    try {
      await updateStudyGroupDetails({
        groupId: group!.id,
        title,
        topic,
        description,
        location,
        capacity,
        meetingAt: meetingAtRaw ? baghdadInputToIso(meetingAtRaw) : group!.meeting_at,
      })
      setEditMode(false)
      loadData()
    } catch (err) {
      setActionError(errorMessage(err, 'Could not update group details.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4">
        <Link to="/study-groups" className="text-sm font-medium text-brand-600 hover:underline">
          ← Back to study groups
        </Link>
      </div>

      {actionError && <Notice kind="error">{actionError}</Notice>}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-900">
              {group.topic}
            </span>
            <GroupStatusBadge group={group} />
          </div>
          <GroupJoinLeaveButton group={group} onChanged={loadData} />
        </div>

        <h1 className="mt-4 text-3xl font-extrabold text-navy-900">{group.title}</h1>

        {group.club_name && (
          <p className="mt-1 text-sm font-medium text-indigo-700">
            Associated with club: <Link to={`/clubs/${group.club_id}`} className="hover:underline">{group.club_name}</Link>
          </p>
        )}

        <div className="mt-6 grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
          <div>
            <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500">Meeting Time</span>
            <span className="mt-1 block text-sm font-medium text-slate-800">{formatBaghdad(group.meeting_at)}</span>
          </div>
          <div>
            <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500">Location</span>
            <span className="mt-1 block text-sm font-medium text-slate-800">{group.location}</span>
          </div>
          <div>
            <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500">Organizer</span>
            <Link
              to={`/profiles/${group.organizer_id}`}
              className="mt-1 inline-block text-sm font-medium text-brand-700 hover:underline"
            >
              {group.organizer_name}
            </Link>
          </div>
          <div>
            <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500">Attendance</span>
            <span className="mt-1 block text-sm font-medium text-slate-800">
              {group.member_count} / {group.capacity} spots filled
            </span>
          </div>
        </div>

        <div className="mt-6">
          <h2 className="text-base font-bold text-navy-900">About this Study Session</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
            {group.description || 'No additional description provided.'}
          </p>
        </div>

        {/* Participant List (Visible only to authorized members or organizer) */}
        <div className="mt-8 border-t border-slate-100 pt-6">
          <h2 className="text-base font-bold text-navy-900">
            Participants ({group.member_count} of {group.capacity})
          </h2>

          {participants ? (
            <ul className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200">
              {participants.map((p) => (
                <li key={p.user_id} className="flex items-center justify-between p-3 text-sm">
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/profiles/${p.user_id}`}
                      className="font-medium text-slate-800 hover:text-brand-700 hover:underline"
                    >
                      {p.display_name}
                    </Link>
                    {p.user_id === group.organizer_id && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">Organizer</span>
                    )}
                  </div>
                  {canManage && p.user_id !== group.organizer_id && (
                    <button
                      onClick={() => handleRemoveParticipant(p.user_id)}
                      disabled={busy}
                      className={secondaryBtn}
                    >
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs italic text-slate-500">
              Join this study group to view the names of fellow participants.
            </p>
          )}
        </div>

        {/* Organizer Management Controls */}
        {canManage && (
          <div className="mt-10 border-t border-slate-200 pt-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-navy-900">Organizer Controls</h2>
              <div className="flex gap-2">
                <button
                  onClick={() => setEditMode(!editMode)}
                  className={secondaryBtn}
                >
                  {editMode ? 'Close Edit' : 'Edit Details'}
                </button>
                {group.status !== 'cancelled' && (
                  <button
                    onClick={handleCancelGroup}
                    disabled={busy}
                    className="rounded-md border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    Cancel Group
                  </button>
                )}
              </div>
            </div>

            {editMode && (
              <form onSubmit={handleUpdateDetails} className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-5">
                <h3 className="mb-3 text-sm font-bold text-navy-900">Edit Study Group</h3>
                <Field id="edit-title" label="Title">
                  <input id="edit-title" name="title" defaultValue={group.title} className={inputCls} required />
                </Field>
                <Field id="edit-topic" label="Course / Topic">
                  <input id="edit-topic" name="topic" defaultValue={group.topic} className={inputCls} required />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id="edit-capacity" label={`Capacity (min ${group.member_count}, max 100)`}>
                    <input
                      id="edit-capacity"
                      name="capacity"
                      type="number"
                      min={group.member_count}
                      max={100}
                      defaultValue={group.capacity}
                      className={inputCls}
                      required
                    />
                  </Field>
                  <Field id="edit-location" label="Location">
                    <input id="edit-location" name="location" defaultValue={group.location} className={inputCls} required />
                  </Field>
                </div>
                <Field id="edit-meeting" label="Meeting Time in Asia/Baghdad (Leave blank to keep existing)">
                  <input
                    id="edit-meeting"
                    name="meetingAt"
                    type="datetime-local"
                    defaultValue={isoToBaghdadInput(group.meeting_at)}
                    className={inputCls}
                  />
                </Field>
                <Field id="edit-desc" label="Description">
                  <textarea id="edit-desc" name="description" rows={3} defaultValue={group.description} className={inputCls} />
                </Field>
                <div className="mt-4 flex justify-end gap-2">
                  <button type="button" onClick={() => setEditMode(false)} className={secondaryBtn}>
                    Cancel
                  </button>
                  <button type="submit" disabled={busy} className={btnCls}>
                    {busy ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
