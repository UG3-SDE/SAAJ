import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { AlertCircle, ArrowLeft, CheckCircle2, Lock, Mail, User as UserIcon } from 'lucide-react'
import { ApiError } from '../lib/api'
import {
  MAX_DISPLAY_NAME_LENGTH,
  loginSchema,
  passwordSchema,
  registerSchema,
} from '../lib/schemas'
import { useAuth } from '../lib/auth'
import { useCampus } from '../campus/CampusContext'

type Errors = Record<string, string>

const spatialInputCls =
  'w-full min-h-[44px] rounded-xl border border-white/20 bg-white/[0.11] px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-white/45 shadow-2xs transition duration-200 hover:border-white/30 hover:bg-white/[0.14] focus:border-white/60 focus:bg-white/[0.16] focus:outline-none focus:ring-3 focus:ring-white/20 aria-[invalid=true]:border-red-300/85 aria-[invalid=true]:ring-red-400/25'

const spatialPrimaryBtnCls =
  'w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-[0_8px_24px_-6px_rgba(255,255,255,0.35)] transition-all duration-200 hover:bg-white/95 hover:shadow-[0_12px_28px_-6px_rgba(255,255,255,0.45)] active:scale-[0.99] disabled:opacity-55 disabled:pointer-events-none cursor-pointer'

function useForm() {
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  return { errors, setErrors, formError, setFormError, info, setInfo, busy, setBusy }
}

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]): Errors {
  const out: Errors = {}
  for (const i of issues) out[String(i.path[0])] ??= i.message
  return out
}

function formatAuthError(err: unknown, fallback: string) {
  if (err instanceof ApiError && err.message) {
    return err.message
  }
  if (err instanceof Error && err.message) {
    return err.message
  }
  return fallback
}

function GlassField({
  id,
  label,
  error,
  children,
}: {
  id: string
  label: string
  error?: string
  children: ReactNode
}) {
  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-white/85">
        {label}
      </label>
      {children}
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-200"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-300" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}

function GlassNotice({ kind, children }: { kind: 'error' | 'success'; children: ReactNode }) {
  const isError = kind === 'error'
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`mb-4 flex items-start gap-2.5 rounded-xl border p-3.5 text-xs font-medium leading-relaxed ${
        isError
          ? 'border-red-300/35 bg-red-950/45 text-red-100'
          : 'border-emerald-300/35 bg-emerald-950/45 text-emerald-100'
      }`}
    >
      {isError ? (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" aria-hidden="true" />
      ) : (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
      )}
      <div className="flex-1">{children}</div>
    </div>
  )
}

function AuthSheet({
  activeTab,
  title,
  subtitle,
  children,
}: {
  activeTab?: 'login' | 'register'
  title: string
  subtitle: string
  children: ReactNode
}) {
  const campus = useCampus()
  const ready = campus ? campus.authPanelReady : true
  const reducedMotion = campus?.reducedMotion ?? false
  const [initiallyReady] = useState(ready)

  // Animate directly on each frosted-glass element (never on a parent wrapper) and keep
  // translateZ(0) active after settle so Chromium/Safari never drop backdrop-filter mid-flight.
  // Skip card-level entrance when already on an auth route (e.g. switching Log in <-> Sign up).
  const skipCardEntrance = reducedMotion || initiallyReady
  const gpuTranslate = ({ y }: { y?: string | number }) =>
    `translate3d(0, ${typeof y === 'number' ? `${y}px` : y ?? '0px'}, 0)`

  return (
    <div
      onClick={() => {
        if (campus && !ready) campus.hurryToAuth()
      }}
      className="mx-auto flex w-full max-w-[412px] flex-1 flex-col items-center justify-center py-4"
    >
      <div className={`w-full ${ready ? 'pointer-events-auto' : 'pointer-events-none'}`}>
        {campus && (
          <div className="mb-3 flex justify-start">
            <motion.div
              initial={skipCardEntrance ? false : { opacity: 0, y: 10 }}
              animate={ready ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
              transformTemplate={gpuTranslate}
              transition={{ duration: skipCardEntrance ? 0.01 : 0.4, ease: [0.22, 1, 0.36, 1] }}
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
        )}

        <motion.div
          initial={skipCardEntrance ? false : { opacity: 0, y: 14 }}
          animate={ready ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
          transformTemplate={gpuTranslate}
          transition={{ duration: skipCardEntrance ? 0.01 : 0.44, ease: [0.22, 1, 0.36, 1] }}
          className="glass-auth-panel relative w-full overflow-hidden rounded-[26px] p-6 text-white sm:p-7"
        >
          {/* Subtle top specular light accent */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
          />

          <div className="mb-5 flex items-center gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/95 p-1.5 shadow-sm ring-1 ring-white/40">
              <img
                src="/ukh-logo.png"
                alt="UKH Emblem"
                className="h-full w-auto object-contain"
              />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-[-0.025em] text-white leading-tight">
                {title}
              </h1>
              <p className="mt-0.5 text-xs text-white/72">{subtitle}</p>
            </div>
          </div>

          {activeTab && (
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="mb-5 grid grid-cols-2 rounded-xl border border-white/15 bg-black/25 p-1 shadow-inner"
            >
              <Link
                to="/login"
                role="tab"
                aria-selected={activeTab === 'login'}
                className={`rounded-lg py-1.5 text-center text-xs font-semibold transition-all duration-200 ${
                  activeTab === 'login'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                Log in
              </Link>
              <Link
                to="/register"
                role="tab"
                aria-selected={activeTab === 'register'}
                className={`rounded-lg py-1.5 text-center text-xs font-semibold transition-all duration-200 ${
                  activeTab === 'register'
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                Sign up
              </Link>
            </div>
          )}

          <motion.div
            key={activeTab ?? title}
            initial={reducedMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            {children}
          </motion.div>
        </motion.div>
      </div>
    </div>
  )
}

export function Login() {
  const f = useForm()
  const nav = useNavigate()
  const loc = useLocation()
  const { user, login } = useAuth()
  const state = loc.state as { from?: string; passwordReset?: boolean } | null
  const from = state?.from ?? '/dashboard'
  const passwordReset = Boolean(state?.passwordReset)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const parsed = loginSchema.safeParse({ email: fd.get('email'), password: fd.get('password') })
    if (!parsed.success) return f.setErrors(fieldErrors(parsed.error.issues))
    f.setErrors({})
    f.setFormError('')
    f.setBusy(true)
    try {
      await login(parsed.data.email, parsed.data.password)
      nav(from, { replace: true })
    } catch (err) {
      f.setFormError(formatAuthError(err, 'Invalid email or password.'))
    } finally {
      f.setBusy(false)
    }
  }

  return (
    <AuthSheet
      activeTab="login"
      title="Welcome back"
      subtitle="Sign in to access UKHConnect clubs and study groups"
    >
      {passwordReset && !user && (
        <GlassNotice kind="success">
          Your password has been updated. Sign in with your new password.
        </GlassNotice>
      )}
      {user && (
        <GlassNotice kind="success">
          You are already signed in.{' '}
          <Link className="font-semibold underline" to="/dashboard">
            Go to dashboard
          </Link>
        </GlassNotice>
      )}
      {f.formError && <GlassNotice kind="error">{f.formError}</GlassNotice>}

      <form onSubmit={onSubmit} noValidate>
        <GlassField id="email" label="Email" error={f.errors.email}>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50"
              aria-hidden="true"
            />
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="student@ukh.edu.krd"
              className={`${spatialInputCls} pl-9.5`}
              aria-invalid={!!f.errors.email}
              aria-describedby={f.errors.email ? 'email-error' : undefined}
            />
          </div>
        </GlassField>

        <GlassField id="password" label="Password" error={f.errors.password}>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50"
              aria-hidden="true"
            />
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              className={`${spatialInputCls} pl-9.5`}
              aria-invalid={!!f.errors.password}
              aria-describedby={f.errors.password ? 'password-error' : undefined}
            />
          </div>
        </GlassField>

        <div className="mb-4 flex justify-end">
          <Link
            className="text-xs font-medium text-white/75 transition hover:text-white hover:underline"
            to="/forgot-password"
          >
            Forgot password?
          </Link>
        </div>

        <button className={spatialPrimaryBtnCls} disabled={f.busy}>
          {f.busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>

      <p className="mt-5 text-center text-xs text-white/68">
        New to UKHConnect?{' '}
        <Link className="font-semibold text-white hover:underline" to="/register">
          Create an account
        </Link>
      </p>
    </AuthSheet>
  )
}

export function Register() {
  const f = useForm()
  const nav = useNavigate()
  const { user, register } = useAuth()

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const parsed = registerSchema.safeParse({
      displayName: fd.get('displayName'),
      email: fd.get('email'),
      password: fd.get('password'),
    })
    if (!parsed.success) return f.setErrors(fieldErrors(parsed.error.issues))
    f.setErrors({})
    f.setFormError('')
    f.setInfo('')
    f.setBusy(true)
    try {
      await register(parsed.data.displayName, parsed.data.email, parsed.data.password)
      nav('/account/edit', { replace: true })
    } catch (err) {
      f.setFormError(formatAuthError(err, 'Could not create your account.'))
    } finally {
      f.setBusy(false)
    }
  }

  return (
    <AuthSheet
      activeTab="register"
      title="Join UKHConnect"
      subtitle="Create your student profile for clubs and study groups"
    >
      {user && (
        <GlassNotice kind="success">
          You are already signed in.{' '}
          <Link className="font-semibold underline" to="/dashboard">
            Go to dashboard
          </Link>
        </GlassNotice>
      )}
      {f.formError && <GlassNotice kind="error">{f.formError}</GlassNotice>}
      {f.info && <GlassNotice kind="success">{f.info}</GlassNotice>}

      <form onSubmit={onSubmit} noValidate>
        <GlassField id="displayName" label="Display name" error={f.errors.displayName}>
          <div className="relative">
            <UserIcon
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50"
              aria-hidden="true"
            />
            <input
              id="displayName"
              name="displayName"
              maxLength={MAX_DISPLAY_NAME_LENGTH}
              autoComplete="nickname"
              placeholder="e.g. Arya Kareem"
              className={`${spatialInputCls} pl-9.5`}
              aria-invalid={!!f.errors.displayName}
              aria-describedby={f.errors.displayName ? 'displayName-error' : undefined}
            />
          </div>
        </GlassField>

        <GlassField id="email" label="Email" error={f.errors.email}>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50"
              aria-hidden="true"
            />
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="student@ukh.edu.krd"
              className={`${spatialInputCls} pl-9.5`}
              aria-invalid={!!f.errors.email}
              aria-describedby={f.errors.email ? 'email-error' : undefined}
            />
          </div>
        </GlassField>

        <GlassField id="password" label="Password (min. 8 characters)" error={f.errors.password}>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50"
              aria-hidden="true"
            />
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              className={`${spatialInputCls} pl-9.5`}
              aria-invalid={!!f.errors.password}
              aria-describedby={f.errors.password ? 'password-error' : undefined}
            />
          </div>
        </GlassField>

        <button className={spatialPrimaryBtnCls} disabled={f.busy}>
          {f.busy ? 'Creating account…' : 'Create account'}
        </button>
      </form>

      <p className="mt-5 text-center text-xs text-white/68">
        Already registered?{' '}
        <Link className="font-semibold text-white hover:underline" to="/login">
          Log in
        </Link>
      </p>
    </AuthSheet>
  )
}

export function ForgotPassword() {
  const f = useForm()
  const { requestPasswordRecovery } = useAuth()

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const email = String(new FormData(e.currentTarget).get('email') ?? '').trim()
    if (!/^\S+@\S+\.\S+$/.test(email)) return f.setErrors({ email: 'Enter a valid email' })
    f.setErrors({})
    f.setFormError('')
    f.setInfo('')
    f.setBusy(true)
    try {
      await requestPasswordRecovery(email)
      f.setInfo('If that email has an account, a reset link has been sent.')
    } catch (err) {
      f.setFormError(formatAuthError(err, 'Unable to request a password reset right now.'))
    } finally {
      f.setBusy(false)
    }
  }

  return (
    <AuthSheet
      title="Reset password"
      subtitle="We will send a secure recovery link to your email"
    >
      {f.formError && <GlassNotice kind="error">{f.formError}</GlassNotice>}
      {f.info && <GlassNotice kind="success">{f.info}</GlassNotice>}

      <form onSubmit={onSubmit} noValidate>
        <GlassField id="email" label="Email" error={f.errors.email}>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50"
              aria-hidden="true"
            />
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="student@ukh.edu.krd"
              className={`${spatialInputCls} pl-9.5`}
              aria-invalid={!!f.errors.email}
            />
          </div>
        </GlassField>

        <button className={spatialPrimaryBtnCls} disabled={f.busy}>
          {f.busy ? 'Sending…' : 'Send reset link'}
        </button>
      </form>

      <p className="mt-5 text-center text-xs text-white/68">
        Remembered your password?{' '}
        <Link className="font-semibold text-white hover:underline" to="/login">
          Back to log in
        </Link>
      </p>
    </AuthSheet>
  )
}

export function UpdatePassword() {
  const f = useForm()
  const nav = useNavigate()
  const loc = useLocation()
  const { resetPassword } = useAuth()

  const token = useMemo(() => {
    const rawHash = loc.hash || window.location.hash || ''
    const params = new URLSearchParams(rawHash.replace(/^#/, ''))
    return params.get('token')?.trim() ?? ''
  }, [loc.hash])

  const hasValidFormat = /^[A-Za-z0-9_-]{43}$/.test(token)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const pw = String(new FormData(e.currentTarget).get('password') ?? '')
    const parsedPw = passwordSchema.safeParse(pw)
    if (!parsedPw.success) {
      return f.setErrors({ password: parsedPw.error.issues[0]?.message ?? 'Invalid password' })
    }
    f.setErrors({})
    f.setFormError('')
    f.setBusy(true)
    try {
      await resetPassword(token, parsedPw.data)
      nav('/login', { replace: true, state: { passwordReset: true } })
    } catch (err) {
      f.setFormError(formatAuthError(err, 'This reset link is invalid or has expired.'))
    } finally {
      f.setBusy(false)
    }
  }

  if (!hasValidFormat) {
    return (
      <AuthSheet title="Link expired" subtitle="This password recovery link is no longer valid">
        <GlassNotice kind="error">This reset link is invalid or has expired.</GlassNotice>
        <Link className={`${spatialPrimaryBtnCls} mt-2`} to="/forgot-password">
          Request a new link
        </Link>
      </AuthSheet>
    )
  }

  return (
    <AuthSheet
      title="Choose a new password"
      subtitle="Update your UKHConnect account credentials"
    >
      {f.formError && <GlassNotice kind="error">{f.formError}</GlassNotice>}
      <form onSubmit={onSubmit} noValidate>
        <GlassField id="password" label="New password (min. 8 characters)" error={f.errors.password}>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50"
              aria-hidden="true"
            />
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              className={`${spatialInputCls} pl-9.5`}
              aria-invalid={!!f.errors.password}
            />
          </div>
        </GlassField>
        <button className={spatialPrimaryBtnCls} disabled={f.busy}>
          {f.busy ? 'Saving…' : 'Update password'}
        </button>
      </form>
    </AuthSheet>
  )
}
