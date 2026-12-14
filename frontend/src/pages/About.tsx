import { useAuth } from '../lib/auth'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeft, ShieldAlert } from 'lucide-react'
import { useCampus } from '../campus/CampusContext'

export default function About() {
  const campus = useCampus()
  const { user } = useAuth()
  const reducedMotion = campus?.reducedMotion ?? false
  const gpuTranslate = ({ y }: { y?: string | number }) =>
    `translate3d(0, ${typeof y === 'number' ? `${y}px` : y ?? '0px'}, 0)`

  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center py-4">
      <div className="w-full">
        <div className="mb-3 flex justify-start">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transformTemplate={gpuTranslate}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="glass-pill rounded-full"
          >
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-white/90 transition-colors hover:bg-white/12 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to campus
            </Link>
          </motion.div>
        </div>

        <motion.article
          initial={reducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transformTemplate={gpuTranslate}
          transition={{ duration: 0.44, ease: [0.22, 1, 0.36, 1] }}
          className="glass-auth-panel relative w-full overflow-hidden rounded-[26px] p-6 text-white sm:p-8"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
          />
          <p className="text-[11px] font-medium tracking-[0.14em] text-white/65 uppercase">
            University of Kurdistan Hewlêr
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-white">
            About UKHConnect
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-white/80">
            UKHConnect helps students discover campus clubs, follow leader announcements, and
            organize course-based study groups with privacy-first student profiles.
          </p>

          <div className="mt-5 flex items-start gap-3 rounded-2xl border border-amber-200/25 bg-amber-950/35 p-4 text-xs leading-relaxed text-amber-100/95 sm:text-[13px]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
            <div>
              <strong className="font-semibold text-white">Student Prototype Disclaimer:</strong>{' '}
              This is an educational student prototype and personal experimental project. It is not
              an official service of the University of Kurdistan Hewlêr, is not endorsed by
              university administration, and does not replace official university email or Moodle.
              Registering does not verify that you are a UKH student.
            </div>
          </div>

          {!user && (
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <Link
                to="/register"
                className="inline-flex items-center justify-center rounded-full bg-white px-5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-white/92"
              >
                Sign up
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center justify-center rounded-full border border-white/24 bg-white/10 px-5 py-2 text-xs font-medium text-white transition hover:bg-white/18"
              >
                Log in
              </Link>
            </div>
          )}
        </motion.article>
      </div>
    </div>
  )
}
