import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Sparkles, X } from 'lucide-react'
import ModalPortal, { useModalAccessibility } from './ModalPortal'
import { Field, Notice, btnCls, inputCls } from './ui'
import { extractErrorMessage } from '../lib/api'
import {
  listMyClubRequests,
  submitClubRequest,
  type ClubRequest,
} from '../lib/clubRequests'

interface ProposeClubModalProps {
  open: boolean
  onClose: () => void
}

export default function ProposeClubModal({ open, onClose }: ProposeClubModalProps) {
  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [shortDescription, setShortDescription] = useState('')
  const [description, setDescription] = useState('')
  const [myRequests, setMyRequests] = useState<ClubRequest[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const dialogRef = useRef<HTMLDivElement>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)

  useModalAccessibility({
    open,
    onClose,
    containerRef: dialogRef,
    initialFocusRef: nameInputRef,
  })

  const loadHistory = useCallback(async (signal?: AbortSignal) => {
    setLoadingHistory(true)
    setHistoryError('')
    try {
      const rows = await listMyClubRequests(signal)
      if (!signal?.aborted) setMyRequests(rows)
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      if (!signal?.aborted) {
        setMyRequests([])
        setHistoryError(extractErrorMessage(err, 'Could not load your previous proposals.'))
      }
    } finally {
      if (!signal?.aborted) setLoadingHistory(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    setError('')
    setSuccess('')
    const controller = new AbortController()
    loadHistory(controller.signal)
    return () => controller.abort()
  }, [open, loadHistory])

  if (!open) return null

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!name.trim() || !category.trim() || !description.trim()) {
      setError('Club name, category, and full description are required.')
      return
    }
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      const created = await submitClubRequest({
        name: name.trim(),
        category: category.trim(),
        shortDescription: shortDescription.trim(),
        description: description.trim(),
      })
      setMyRequests((prev) => [created, ...prev])
      setName('')
      setCategory('')
      setShortDescription('')
      setDescription('')
      setSuccess('Your club proposal has been submitted for administrator review!')
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not submit your club proposal.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <ModalPortal open={open}>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/65 p-4 backdrop-blur-xs"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose()
        }}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="propose-club-title"
          className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
        >
          <header className="flex items-start justify-between gap-4 bg-navy-900 px-6 py-5 text-white">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-blue-100">
                <Sparkles size={12} />
                New Student Club
              </div>
              <h2 id="propose-club-title" className="mt-2 text-xl font-bold tracking-tight">
                Propose a Campus Club
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                Submit your club idea for UKH administrator review. Once approved, you become the
                founding club leader automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close proposal form"
              className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-300 hover:bg-white/15 hover:text-white"
            >
              <X size={18} />
            </button>
          </header>

          <div className="flex-1 overflow-y-auto p-6">
            {error && <Notice kind="error">{error}</Notice>}
            {success && <Notice kind="success">{success}</Notice>}

            <form onSubmit={handleSubmit} noValidate>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="proposal-name" label="Club Name">
                  <input
                    ref={nameInputRef}
                    id="proposal-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={100}
                  placeholder="e.g. UKH AI & Robotics Society"
                  className={inputCls}
                />
              </Field>
              <Field id="proposal-category" label="Category">
                <input
                  id="proposal-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  maxLength={50}
                  placeholder="e.g. Technology, Arts, Sports"
                  className={inputCls}
                />
              </Field>
            </div>

            <Field id="proposal-short" label="Short Summary (Optional)">
              <input
                id="proposal-short"
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                maxLength={160}
                placeholder="One-line summary shown in the club directory"
                className={inputCls}
              />
            </Field>

            <Field id="proposal-desc" label="Full Description & Mission">
              <textarea
                id="proposal-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={500}
                placeholder="What activities, workshops, or events will this club organize?"
                className={inputCls}
              />
            </Field>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                Close
              </button>
              <button type="submit" disabled={busy} className={btnCls}>
                {busy ? 'Submitting…' : 'Submit Proposal'}
              </button>
            </div>
          </form>

          {historyError ? (
            <section className="mt-6 border-t border-slate-100 pt-4" aria-label="My club proposals">
              <Notice kind="error">{historyError}</Notice>
              <button
                type="button"
                onClick={() => loadHistory()}
                className="mt-2 cursor-pointer text-xs font-semibold text-brand-700 hover:underline"
              >
                Try again
              </button>
            </section>
          ) : loadingHistory && myRequests.length === 0 ? (
            <p className="mt-6 border-t border-slate-100 pt-4 text-xs text-slate-500">
              Loading your submitted proposals…
            </p>
          ) : myRequests.length > 0 && (
            <section className="mt-6 border-t border-slate-100 pt-4" aria-label="My club proposals">
              <h3 className="text-xs font-bold uppercase tracking-wider text-navy-900">
                My Submitted Proposals ({myRequests.length})
              </h3>
              <ul className="mt-2.5 space-y-2">
                {myRequests.map((req) => {
                  const badge =
                    req.status === 'APPROVED'
                      ? 'bg-emerald-100 text-emerald-800'
                      : req.status === 'REJECTED'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-amber-100 text-amber-800'
                  return (
                    <li
                      key={req.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-navy-950">{req.name}</strong>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${badge}`}>
                          {req.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-slate-600">{req.category}</p>
                      {req.reviewNote && (
                        <p className="mt-1 text-slate-700">
                          <strong>Admin note:</strong> {req.reviewNote}
                        </p>
                      )}
                      {req.createdClubId && (
                        <Link
                          to={`/clubs/${req.createdClubId}`}
                          onClick={onClose}
                          className="mt-1.5 inline-block font-semibold text-brand-700 hover:underline"
                        >
                          Open created club →
                        </Link>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
          </div>
        </div>
      </div>
    </ModalPortal>
  )
}
