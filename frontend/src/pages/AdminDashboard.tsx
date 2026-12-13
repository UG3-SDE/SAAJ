import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Loading } from '../components/ProtectedRoute'
import { Field, Notice, btnCls, inputCls } from '../components/ui'
import {
  adminArchiveStudyGroup,
  adminAssignLeader,
  adminCancelStudyGroup,
  adminCreateClub,
  adminEditClub,
  adminHideAnnouncement,
  adminRemoveLeader,
  adminSetClubArchived,
  fetchAdminAnnouncements,
  fetchAdminClubs,
  fetchAdminCounts,
  fetchAdminStudents,
  fetchAdminStudyGroups,
  fetchModerationLog,
  type ModerationEntry,
  type SystemCounts,
} from '../lib/admin'
import {
  approveClubRequest,
  listAdminClubRequests,
  rejectClubRequest,
  type ClubRequest,
} from '../lib/clubRequests'
import { useAuth } from '../lib/auth'
import { errorMessage, fetchLeaders, type Announcement, type Club, type Person } from '../lib/clubs'
import type { StudyGroup } from '../lib/studyGroups'
import { formatBaghdad } from '../lib/time'
import AccessDenied from './AccessDenied'

interface StudentOption {
  id: string
  display_name: string
}

export default function AdminDashboard() {
  const { isAdmin, loading: authLoading, refreshSession } = useAuth()
  const [counts, setCounts] = useState<SystemCounts | null>(null)
  const [clubs, setClubs] = useState<Club[]>([])
  const [students, setStudents] = useState<StudentOption[]>([])
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [studyGroups, setStudyGroups] = useState<StudyGroup[]>([])
  const [noticeLimit, setNoticeLimit] = useState(10)
  const [groupLimit, setGroupLimit] = useState(10)
  const [moderationLog, setModerationLog] = useState<ModerationEntry[]>([])
  const [clubRequests, setClubRequests] = useState<ClubRequest[]>([])
  const [clubRequestsError, setClubRequestsError] = useState('')
  const [clubLeaders, setClubLeaders] = useState<Person[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)

  // Club create/edit state
  const [showCreateClub, setShowCreateClub] = useState(false)
  const [editingClub, setEditingClub] = useState<Club | null>(null)

  // Leadership management state
  const [selectedClubForLeader, setSelectedClubForLeader] = useState('')
  const [selectedStudentForLeader, setSelectedStudentForLeader] = useState('')

  // Direct moderation state (US-14)
  const [moderationReason, setModerationReason] = useState('')

  const loadClubRequests = useCallback(async () => {
    setClubRequestsError('')
    try {
      const rows = await listAdminClubRequests()
      setClubRequests(rows)
    } catch (err) {
      setClubRequests([])
      setClubRequestsError(errorMessage(err, 'Could not load club creation proposals.'))
    }
  }, [])

  const loadAdminData = useCallback(async () => {
    setLoading(true)
    setError('')
    setClubRequestsError('')
    try {
      const [countsData, clubsList, studentsList, noticesList, groupsList, logEntries] =
        await Promise.all([
          fetchAdminCounts(),
          fetchAdminClubs(),
          fetchAdminStudents(),
          fetchAdminAnnouncements(),
          fetchAdminStudyGroups(),
          fetchModerationLog(),
        ])

      setCounts(countsData)
      setClubs(clubsList)
      setStudents(studentsList)
      setAnnouncements(noticesList)
      setStudyGroups(groupsList)
      setModerationLog(logEntries)
      await loadClubRequests()
    } catch (err) {
      setError(errorMessage(err, 'Failed to load administrator data.'))
    } finally {
      setLoading(false)
    }
  }, [loadClubRequests])

  useEffect(() => {
    if (isAdmin) loadAdminData()
  }, [isAdmin, loadAdminData])

  useEffect(() => {
    if (!selectedClubForLeader) {
      setClubLeaders([])
      return
    }
    fetchLeaders(selectedClubForLeader)
      .then(setClubLeaders)
      .catch(() => setClubLeaders([]))
  }, [selectedClubForLeader, clubs])

  if (authLoading) return <Loading label="Checking permissions…" />
  if (!isAdmin) return <AccessDenied />
  if (loading) return <Loading label="Loading admin dashboard…" />

  async function handleCreateClub(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const name = String(fd.get('name') || '').trim()
    const category = String(fd.get('category') || '').trim()
    const shortDescription = String(fd.get('shortDescription') || '').trim()
    const description = String(fd.get('description') || '').trim()

    if (!name || !category || !description) {
      setError('Please provide club name, category, and full description.')
      return
    }

    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await adminCreateClub({ name, category, shortDescription, description })
      setSuccess(`Club "${name}" created successfully.`)
      setShowCreateClub(false)
      await loadAdminData()
    } catch (err) {
      setError(errorMessage(err, 'Could not create club.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleEditClub(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!editingClub) return
    const fd = new FormData(e.currentTarget)
    const name = String(fd.get('name') || '').trim()
    const category = String(fd.get('category') || '').trim()
    const shortDescription = String(fd.get('shortDescription') || '').trim()
    const description = String(fd.get('description') || '').trim()

    if (!name || !category || !description) {
      setError('Please provide club name, category, and full description.')
      return
    }

    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await adminEditClub(editingClub.id, { name, category, shortDescription, description })
      setSuccess(`Club "${name}" updated successfully.`)
      setEditingClub(null)
      await loadAdminData()
    } catch (err) {
      setError(errorMessage(err, 'Could not update club.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleToggleArchive(club: Club) {
    const isCurrentlyArchived = Boolean(club.archived_at)
    const actionLabel = isCurrentlyArchived ? 'restore' : 'archive'
    if (!confirm(`Are you sure you want to ${actionLabel} "${club.name}"?`)) return

    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await adminSetClubArchived(club.id, !isCurrentlyArchived)
      setSuccess(`Club "${club.name}" was ${isCurrentlyArchived ? 'restored' : 'archived'}.`)
      if (editingClub?.id === club.id) {
        setEditingClub(null)
      }
      await loadAdminData()
    } catch (err) {
      setError(errorMessage(err, `Failed to ${actionLabel} club.`))
    } finally {
      setBusy(false)
    }
  }

  async function handleAssignLeader(e: FormEvent) {
    e.preventDefault()
    if (!selectedClubForLeader || !selectedStudentForLeader) {
      setError('Select both a club and a student to assign leadership.')
      return
    }

    setBusy(true)
    setError('')
    setSuccess('')
    try {
      const updatedLeaders = await adminAssignLeader(
        selectedClubForLeader,
        selectedStudentForLeader,
      )
      setClubLeaders(updatedLeaders)
      setSuccess('Club leader assigned successfully.')
      setSelectedStudentForLeader('')
      await refreshSession()
      await loadAdminData()
    } catch (err) {
      setError(errorMessage(err, 'Failed to assign club leader.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleRemoveLeader(studentId: string, studentName: string) {
    if (!selectedClubForLeader) return
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await adminRemoveLeader(selectedClubForLeader, studentId)
      setSuccess(`Removed leadership for ${studentName}.`)
      await refreshSession()
      await loadAdminData()
    } catch (err) {
      setError(errorMessage(err, 'Failed to remove club leader.'))
    } finally {
      setBusy(false)
    }
  }

  function requireReason(): string | null {
    const trimmed = moderationReason.trim()
    if (!trimmed) {
      setError('Enter a moderation reason (1–300 characters) before performing a moderation action.')
      return null
    }
    return trimmed
  }

  async function handleHideAnnouncement(announcement: Announcement) {
    const reason = requireReason()
    if (!reason) return
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await adminHideAnnouncement(announcement.id, reason)
      setSuccess(`Hidden announcement "${announcement.title}".`)
      setModerationReason('')
      await loadAdminData()
    } catch (err) {
      setError(errorMessage(err, 'Failed to hide announcement.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleModerateGroup(group: StudyGroup, mode: 'cancel' | 'archive') {
    const reason = requireReason()
    if (!reason) return
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      if (mode === 'cancel') {
        await adminCancelStudyGroup(group.id, reason)
        setSuccess(`Cancelled study group "${group.title}".`)
      } else {
        await adminArchiveStudyGroup(group.id, reason)
        setSuccess(`Archived study group "${group.title}".`)
      }
      setModerationReason('')
      await loadAdminData()
    } catch (err) {
      setError(errorMessage(err, `Failed to ${mode} study group.`))
    } finally {
      setBusy(false)
    }
  }

  async function handleApproveClubRequest(req: ClubRequest) {
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await approveClubRequest(req.id, moderationReason.trim())
      setSuccess(`Approved "${req.name}" and assigned ${req.requesterName} as club leader.`)
      setModerationReason('')
      await loadAdminData()
    } catch (err) {
      setError(errorMessage(err, 'Failed to approve club request.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleRejectClubRequest(req: ClubRequest) {
    const reason = moderationReason.trim()
    if (!reason) {
      setError('Enter a moderation/review reason below before rejecting a club proposal.')
      return
    }
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await rejectClubRequest(req.id, reason)
      setSuccess(`Rejected club proposal "${req.name}".`)
      setModerationReason('')
      await loadAdminData()
    } catch (err) {
      setError(errorMessage(err, 'Failed to reject club request.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">Administrator Console</h1>
        <p className="mt-1 text-sm text-slate-600">
          Oversee campus clubs, manage leadership roles, moderate content, and observe live system counts.
        </p>
      </div>

      {error && <Notice kind="error">{error}</Notice>}
      {success && <Notice kind="success">{success}</Notice>}

      {counts && (
        <section aria-labelledby="counts-h">
          <h2 id="counts-h" className="sr-only">System Counts</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="text-xs font-semibold uppercase text-slate-500">Registered Students</span>
              <p className="mt-2 text-3xl font-extrabold text-navy-900">{counts.total_students}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="text-xs font-semibold uppercase text-slate-500">Active Clubs</span>
              <p className="mt-2 text-3xl font-extrabold text-brand-600">{counts.active_clubs}</p>
              {Number(counts.archived_clubs) > 0 && (
                <span className="text-xs text-slate-500">({counts.archived_clubs} archived)</span>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="text-xs font-semibold uppercase text-slate-500">Active Study Groups</span>
              <p className="mt-2 text-3xl font-extrabold text-green-700">{counts.scheduled_study_groups}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <span className="text-xs font-semibold uppercase text-slate-500">Visible Announcements</span>
              <p className="mt-2 text-3xl font-extrabold text-indigo-700">{counts.total_announcements}</p>
            </div>
          </div>
        </section>
      )}

      {/* Student Club Proposals (US-11) */}
      {(clubRequests.length > 0 || clubRequestsError) && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-navy-900">Club Creation Proposals</h2>
              <p className="text-xs text-slate-500">
                Approve a student proposal to create the club and assign the proposer as club leader,
                or reject with a review reason.
              </p>
            </div>
            {!clubRequestsError && (
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
                {clubRequests.filter((r) => r.status === 'PENDING').length} pending
              </span>
            )}
          </div>

          {clubRequestsError ? (
            <div className="mt-4 space-y-2">
              <Notice kind="error">{clubRequestsError}</Notice>
              <button
                type="button"
                onClick={() => loadClubRequests()}
                className="cursor-pointer text-xs font-semibold text-brand-700 hover:underline"
              >
                Try again
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {clubRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-sm text-navy-900">{req.name}</strong>
                      <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {req.category}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          req.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : req.status === 'REJECTED'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-700">{req.description}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Proposed by <strong>{req.requesterName}</strong> · {formatBaghdad(req.createdAt)}
                      {req.reviewerName ? ` · Reviewed by ${req.reviewerName}` : ''}
                      {req.reviewNote ? ` · Note: ${req.reviewNote}` : ''}
                    </p>
                  </div>

                  {req.status === 'PENDING' && (
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleApproveClubRequest(req)}
                        className="cursor-pointer rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                      >
                        Approve &amp; Create
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRejectClubRequest(req)}
                        className="cursor-pointer rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Club Management (US-13) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-bold text-navy-900">Club Management</h2>
            <p className="text-xs text-slate-500">Create, edit, archive, or restore official campus clubs.</p>
          </div>
          <button
            onClick={() => {
              setEditingClub(null)
              setShowCreateClub(!showCreateClub)
            }}
            className={btnCls}
          >
            {showCreateClub ? 'Close form' : '+ Add new club'}
          </button>
        </div>

        {showCreateClub && (
          <form onSubmit={handleCreateClub} className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-5">
            <h3 className="mb-3 text-sm font-bold text-navy-900">Create a New Club</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="c-name" label="Club Name">
                <input id="c-name" name="name" maxLength={100} placeholder="e.g. Robotics Club" className={inputCls} required />
              </Field>
              <Field id="c-cat" label="Category">
                <input id="c-cat" name="category" maxLength={50} placeholder="e.g. Engineering or Movie" className={inputCls} required />
              </Field>
            </div>
            <Field id="c-short" label="Short Description (max 160 characters)">
              <input id="c-short" name="shortDescription" maxLength={160} className={inputCls} />
            </Field>
            <Field id="c-desc" label="Full Description (max 500 characters)">
              <textarea id="c-desc" name="description" maxLength={500} rows={3} className={inputCls} required />
            </Field>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreateClub(false)} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium">Cancel</button>
              <button type="submit" disabled={busy} className={btnCls}>{busy ? 'Creating…' : 'Create Club'}</button>
            </div>
          </form>
        )}

        {editingClub && (
          <form key={editingClub.id} onSubmit={handleEditClub} className="mt-5 rounded-xl border border-blue-200 bg-blue-50/40 p-5">
            <h3 className="mb-3 text-sm font-bold text-navy-900">Edit Club: {editingClub.name}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="e-name" label="Club Name">
                <input id="e-name" name="name" maxLength={100} defaultValue={editingClub.name} className={inputCls} required />
              </Field>
              <Field id="e-cat" label="Category">
                <input id="e-cat" name="category" maxLength={50} defaultValue={editingClub.category} className={inputCls} required />
              </Field>
            </div>
            <Field id="e-short" label="Short Description (max 160 characters)">
              <input id="e-short" name="shortDescription" maxLength={160} defaultValue={editingClub.short_description} className={inputCls} />
            </Field>
            <Field id="e-desc" label="Full Description (max 500 characters)">
              <textarea id="e-desc" name="description" maxLength={500} rows={3} defaultValue={editingClub.description} className={inputCls} required />
            </Field>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setEditingClub(null)} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium">Cancel</button>
              <button type="submit" disabled={busy} className={btnCls}>{busy ? 'Saving…' : 'Save Club'}</button>
            </div>
          </form>
        )}

        {/* Mobile card layout for Club Management (< 640px) */}
        <div className="mt-5 space-y-3 sm:hidden">
          {clubs.map((c) => (
            <div
              key={c.id}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    to={`/clubs/${c.id}`}
                    className="block truncate text-sm font-semibold text-navy-900 hover:underline"
                  >
                    {c.name}
                  </Link>
                  <p className="mt-0.5 text-slate-600">
                    {c.category} · {c.member_count} {c.member_count === 1 ? 'member' : 'members'}
                  </p>
                </div>
                {c.archived_at ? (
                  <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 font-medium text-slate-700">
                    Archived
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full bg-green-100 px-2 py-0.5 font-medium text-green-800">
                    Active
                  </span>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-200/70 pt-2.5">
                {!c.archived_at && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateClub(false)
                      setEditingClub(c)
                    }}
                    disabled={busy}
                    className="min-h-[38px] flex-1 cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Edit
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleToggleArchive(c)}
                  disabled={busy}
                  className="min-h-[38px] flex-1 cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {c.archived_at ? 'Restore' : 'Archive'}
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop & tablet Club Management table (sm+) */}
        <div className="mt-6 hidden overflow-x-auto sm:block">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
              <tr>
                <th className="p-3">Club Name</th>
                <th className="p-3">Category</th>
                <th className="p-3">Members</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {clubs.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="p-3 font-semibold text-navy-900">
                    <Link to={`/clubs/${c.id}`} className="hover:underline">{c.name}</Link>
                  </td>
                  <td className="p-3">{c.category}</td>
                  <td className="p-3">{c.member_count}</td>
                  <td className="p-3">
                    {c.archived_at ? (
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 font-medium text-slate-700">Archived</span>
                    ) : (
                      <span className="rounded-full bg-green-100 px-2 py-0.5 font-medium text-green-800">Active</span>
                    )}
                  </td>
                  <td className="p-3 text-right">
                    <div className="inline-flex gap-2">
                      {!c.archived_at && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowCreateClub(false)
                            setEditingClub(c)
                          }}
                          disabled={busy}
                          className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Edit
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleArchive(c)}
                        disabled={busy}
                        className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        {c.archived_at ? 'Restore' : 'Archive'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Leader Assignment & Revocation (US-13) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-navy-900">Club Leadership Governance</h2>
        <p className="text-xs text-slate-500">
          Assign registered students as club leaders or revoke existing leadership roles.
        </p>

        <form onSubmit={handleAssignLeader} className="mt-4 grid gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="assign-club" className="block text-xs font-semibold text-slate-700">Select Club</label>
            <select
              id="assign-club"
              value={selectedClubForLeader}
              onChange={(e) => setSelectedClubForLeader(e.target.value)}
              className={inputCls}
              required
            >
              <option value="">-- Choose Club --</option>
              {clubs.filter((c) => !c.archived_at).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="assign-student" className="block text-xs font-semibold text-slate-700">Select Student</label>
            <select
              id="assign-student"
              value={selectedStudentForLeader}
              onChange={(e) => setSelectedStudentForLeader(e.target.value)}
              className={inputCls}
              required
            >
              <option value="">-- Choose Student --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.display_name}</option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <button type="submit" disabled={busy} className={btnCls}>
              {busy ? 'Assigning…' : 'Assign Leadership'}
            </button>
          </div>
        </form>

        {selectedClubForLeader && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Current Leaders of Selected Club
            </h3>
            {clubLeaders.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No leaders currently assigned to this club.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
                {clubLeaders.map((leader) => (
                  <li key={leader.user_id} className="flex items-center justify-between px-3.5 py-2.5 text-xs">
                    <Link to={`/profiles/${leader.user_id}`} className="font-semibold text-navy-900 hover:underline">
                      {leader.display_name}
                    </Link>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRemoveLeader(leader.user_id, leader.display_name)}
                      className="rounded border border-red-200 bg-red-50 px-2.5 py-1 font-medium text-red-700 hover:bg-red-100"
                    >
                      Remove leader
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Direct Content Moderation (US-14) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-navy-900">Direct Content Moderation</h2>
        <p className="text-xs text-slate-500">
          Directly hide inappropriate announcements or cancel/archive study groups with an audited reason.
        </p>

        <div className="mt-4 max-w-xl">
          <Field id="mod-reason" label="Moderation Reason (required for moderation actions, max 300 characters)">
            <input
              id="mod-reason"
              value={moderationReason}
              onChange={(e) => setModerationReason(e.target.value)}
              maxLength={300}
              placeholder="e.g. Violates campus community guidelines or duplicate listing"
              className={inputCls}
            />
          </Field>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div>
            <h3 className="text-sm font-bold text-navy-900">Recent Visible Announcements</h3>
            {announcements.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No active announcements to moderate.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
                {announcements.slice(0, noticeLimit).map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-3 p-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-navy-900">{a.title}</p>
                      <p className="mt-0.5 text-slate-500">
                        {a.club_name} · {formatBaghdad(a.created_at)}
                      </p>
                      <p className="mt-1 line-clamp-2 text-slate-700">{a.body}</p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleHideAnnouncement(a)}
                      className="shrink-0 rounded border border-amber-300 bg-amber-50 px-2.5 py-1 font-medium text-amber-900 hover:bg-amber-100"
                    >
                      Hide
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {announcements.length > noticeLimit && (
              <button type="button" className={btnCls} onClick={() => setNoticeLimit(count => count + 10)}>
                Show more announcements
              </button>
            )}
          </div>

          <div>
            <h3 className="text-sm font-bold text-navy-900">Study Groups Oversight</h3>
            {studyGroups.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No study groups recorded.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
                {studyGroups.slice(0, groupLimit).map((g) => {
                  const isArchived = g.raw_status === 'ARCHIVED'
                  const isCancelled = g.raw_status === 'CANCELLED' || g.status === 'cancelled'
                  const isUpcomingOpen =
                    g.raw_status === 'OPEN' && new Date(g.meeting_at).getTime() > Date.now()
                  return (
                    <li key={g.id} className="flex items-start justify-between gap-3 p-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-navy-900">{g.title}</p>
                        <p className="mt-0.5 text-slate-500">
                          {g.topic} · {formatBaghdad(g.meeting_at)} · {g.raw_status ?? g.status}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        {isUpcomingOpen && !isCancelled && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleModerateGroup(g, 'cancel')}
                            className="rounded border border-red-200 bg-red-50 px-2 py-1 font-medium text-red-700 hover:bg-red-100"
                          >
                            Cancel
                          </button>
                        )}
                        {!isArchived && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleModerateGroup(g, 'archive')}
                            className="rounded border border-slate-300 bg-white px-2 py-1 font-medium text-slate-700 hover:bg-slate-100"
                          >
                            Archive
                          </button>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
            {studyGroups.length > groupLimit && (
              <button type="button" className={btnCls} onClick={() => setGroupLimit(count => count + 10)}>
                Show more groups
              </button>
            )}
          </div>
        </div>

        <div className="mt-6 border-t border-slate-100 pt-5">
          <h3 className="text-sm font-bold text-navy-900">Moderation Audit Log ({moderationLog.length})</h3>
          {moderationLog.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No moderation actions have been recorded.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 text-xs">
              {moderationLog.map((entry, idx) => (
                <li key={`${entry.action}-${entry.targetId}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <div>
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono font-semibold text-slate-800">
                      {entry.action}
                    </span>{' '}
                    <span className="text-slate-600">Target #{entry.targetId}:</span>{' '}
                    <span className="font-medium text-slate-900">{entry.reason}</span>
                  </div>
                  <span className="text-slate-500">{formatBaghdad(entry.recordedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
