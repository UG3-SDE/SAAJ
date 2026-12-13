import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, BookOpen, Building2, ShieldCheck, X } from 'lucide-react'
import { getOrCreateModalRoot, useModalAccessibility } from '../components/ModalPortal'
import { useAuth } from '../lib/auth'
import { useCampus } from '../campus/CampusContext'

const PILLARS = [
  {
    icon: Building2,
    category: 'Campus Life',
    title: 'Student Clubs & Communities',
    description:
      'Discover active UKH student organizations, join communities matching your interests, and follow leader announcements.',
    to: '/clubs',
    cta: 'Browse clubs',
  },
  {
    icon: BookOpen,
    category: 'Academic',
    title: 'Course Study Groups',
    description:
      'Find classmates studying your topic, reserve a place, or set up your own session.',
    to: '/study-groups',
    cta: 'Find study groups',
  },
  {
    icon: ShieldCheck,
    category: 'Privacy',
    title: 'Private Student Profiles',
    description:
      'Share your department and academic year across campus while keeping personal email addresses strictly confidential.',
    to: '/account',
    cta: 'Manage profile',
  },
]

export default function Landing() {
  const { user } = useAuth()
  const campus = useCampus()
  const [overviewOpen, setOverviewOpen] = useState(false)

  const overviewTrigger = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDivElement>(null)

  const reducedMotion = campus?.reducedMotion ?? false

  useModalAccessibility({
    open: overviewOpen,
    onClose: () => setOverviewOpen(false),
    containerRef: dialog,
  })

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-end">
      {/* Bottom Spatial Bar — keeps the real UKH architecture & courtyard unobstructed */}
      <div className="flex flex-col gap-3.5 sm:gap-4 lg:flex-row lg:items-end lg:justify-between">
        {/* Compact Frosted-Glass Hero Lockup */}
        <motion.section
          aria-label="UKHConnect Introduction"
          initial={reducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transformTemplate={({ y }) =>
            `translate3d(0, ${typeof y === 'number' ? `${y}px` : y ?? '0px'}, 0)`
          }
          transition={{ duration: 0.54, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
          className="glass-hero-panel relative w-full max-w-[488px] overflow-hidden rounded-[26px] p-6 sm:p-7"
        >
          {/* Subtle top specular edge glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
          />

          <p className="inline-flex items-center gap-2 rounded-full border border-white/18 bg-white/[0.08] px-3 py-1 text-[10.5px] font-semibold tracking-[0.14em] text-white/85 uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.85)]" />
            University of Kurdistan Hewlêr
          </p>

          <h1 className="text-spatial mt-3.5 text-[30px] leading-[1.08] font-semibold tracking-[-0.035em] text-white sm:text-[38px]">
            Where UKH comes together.
          </h1>

          <p className="mt-3 text-[13.5px] leading-relaxed text-white/82 sm:text-[14.5px]">
            Campus clubs, official leader announcements, timetables, and course-based study groups
            in one unified student space.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className="group inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-[13px] font-semibold text-slate-950 shadow-[0_8px_24px_-6px_rgba(255,255,255,0.4)] transition-all duration-200 hover:bg-white/95 hover:shadow-[0_12px_28px_-6px_rgba(255,255,255,0.5)] active:scale-[0.98]"
                >
                  Open Dashboard
                  <ArrowRight
                    className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <Link
                  to="/clubs"
                  className="inline-flex items-center justify-center rounded-full border border-white/26 bg-white/12 px-4.5 py-2.5 text-[13px] font-medium text-white transition-all duration-200 hover:bg-white/20 active:scale-[0.98]"
                >
                  Browse Clubs
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/register"
                  className="group inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-5.5 py-2.5 text-[13px] font-semibold text-slate-950 shadow-[0_8px_24px_-6px_rgba(255,255,255,0.4)] transition-all duration-200 hover:bg-white/95 hover:shadow-[0_12px_28px_-6px_rgba(255,255,255,0.5)] active:scale-[0.98]"
                >
                  Sign up
                  <ArrowRight
                    className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center rounded-full border border-white/26 bg-white/12 px-5 py-2.5 text-[13px] font-medium text-white transition-all duration-200 hover:bg-white/20 active:scale-[0.98]"
                >
                  Log in
                </Link>
              </>
            )}

            <button
              type="button"
              ref={overviewTrigger}
              onClick={() => setOverviewOpen(true)}
              className="cursor-pointer rounded-full px-3.5 py-2 text-xs font-medium text-white/80 transition-colors hover:bg-white/12 hover:text-white"
            >
              Campus overview
            </button>
          </div>
        </motion.section>
      </div>

      {/* Campus Overview Modal Sheet (portaled outside z-20 main so it sits cleanly above the z-30 public header) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {overviewOpen && (
              <div
                className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center sm:p-6"
                onClick={() => setOverviewOpen(false)}
              >
                <motion.div
                  aria-hidden="true"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="fixed inset-0 bg-slate-950/46 backdrop-blur-xs"
                />
                <motion.div
                  ref={dialog}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="campus-overview-title"
                  initial={reducedMotion ? false : { opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
                  transformTemplate={({ y }) =>
                    `translate3d(0, ${typeof y === 'number' ? `${y}px` : y ?? '0px'}, 0)`
                  }
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  className="glass-modal-light relative z-10 max-h-[85dvh] w-full max-w-3xl overflow-y-auto rounded-[26px] p-6 text-slate-900 sm:p-8"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-[11px] font-semibold tracking-[0.12em] text-slate-500 uppercase">
                        University of Kurdistan Hewlêr
                      </p>
                      <h2
                        id="campus-overview-title"
                        className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-slate-950"
                      >
                        Inside UKHConnect
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOverviewOpen(false)}
                      aria-label="Close campus overview"
                      className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-slate-900/6 text-slate-600 transition hover:bg-slate-900/12 hover:text-slate-900"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-3">
                {PILLARS.map((pillar) => {
                  const Icon = pillar.icon
                  return (
                    <div
                      key={pillar.title}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white/85 p-5 shadow-2xs"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900/5 text-slate-800">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="text-[11px] font-medium text-slate-500">
                            {pillar.category}
                          </span>
                        </div>
                        <h3 className="mt-4 text-sm font-semibold text-slate-950">
                          {pillar.title}
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                          {pillar.description}
                        </p>
                      </div>
                      <Link
                        to={user ? pillar.to : '/login'}
                        onClick={() => setOverviewOpen(false)}
                        className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-navy-900 hover:underline"
                      >
                        {pillar.cta}
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    </div>
                  )
                })}
              </div>

              <div className="mt-6 flex flex-col items-start justify-between gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/85 p-4 text-xs text-slate-600 sm:flex-row sm:items-center">
                <p>
                  <strong className="font-semibold text-slate-800">Student Prototype:</strong>{' '}
                  Meeting times are shown in Erbil time. UKHConnect is an independent student project.
                </p>
                <Link
                  to="/about"
                  onClick={() => setOverviewOpen(false)}
                  className="shrink-0 font-semibold text-slate-900 underline-offset-2 hover:underline"
                >
                  Disclaimer
                </Link>
              </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          getOrCreateModalRoot(),
        )}
    </div>
  )
}
