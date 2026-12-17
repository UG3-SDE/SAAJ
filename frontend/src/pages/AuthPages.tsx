import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { AlertCircle, ArrowLeft, CheckCircle2, Lock, Mail, User as UserIcon } from 'lucide-react'
import { ApiError } from '../lib/api'
import {
  MAX_DISPLAY_NAME_LENGTH,
  loginSchema,
  passwordSchema,
  registerSchema,
  universityEmailSchema,
} from '../lib/schemas'
import { useEmailVerification } from '../lib/useEmailVerification'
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
              <p className="mt-0.5 text-xs wrap-anywhere text-white/80">{subtitle}</p>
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

function returnToDashboard(from: unknown) {
  return typeof from === 'string' && /^\/(?![\\/])/.test(from) ? from : '/dashboard'
}

export function Login() {
  const f = useForm()
  const nav = useNavigate()
  const loc = useLocation()
  const { user, login } = useAuth()
  const [needsVerification, setNeedsVerification] = useState(false)
  const state = loc.state as { from?: string; passwordReset?: boolean } | null
  const from = returnToDashboard(state?.from)
  const passwordReset = Boolean(state?.passwordReset)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setNeedsVerification(false)
    const parsed = loginSchema.safeParse({ email: fd.get('email'), password: fd.get('password') })
    if (!parsed.success) return f.setErrors(fieldErrors(parsed.error.issues))
    f.setErrors({})
    f.setFormError('')
    f.setBusy(true)
    try {
      await login(parsed.data.email, parsed.data.password)
      nav(from, { replace: true })
    } catch (err) {
      setNeedsVerification(err instanceof ApiError && err.status === 403 && /verif/i.test(err.message))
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
      {f.formError && (
        <GlassNotice kind="error">
          {f.formError}{' '}
          {needsVerification && (
            <Link className="font-semibold underline" to="/register" state={{ from }}>
              Verify your email
            </Link>
          )}
        </GlassNotice>
      )}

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

const verificationTitle = {
  EMAIL: 'Join UKHConnect',
  CODE: 'Check your inbox',
  REGISTER: 'Create your account',
  EXISTING: 'Confirm your account',
  LOGIN: 'Already verified',
}

export function Register() {
  const f = useForm()
  const nav = useNavigate()
  const loc = useLocation()
  const { user, register, activate } = useAuth()
  const { stage, loadError, submit, retry, changeEmail, expires, resend, timedOut } = useEmailVerification()
  const [code, setCode] = useState('')
  const firstInput = useRef<HTMLInputElement>(null)
  const step = stage?.step
  const codeTime = Math.floor(expires / 60) + ':' + String(expires % 60).padStart(2, '0')

  useEffect(() => {
    if (step && step !== 'EMAIL') firstInput.current?.focus()
  }, [step])

  function clearFeedback() {
    f.setErrors({})
    f.setFormError('')
    f.setInfo('')
  }

  async function perform(action: () => Promise<void>) {
    if (f.busy) return
    clearFeedback()
    f.setBusy(true)
    try {
      await action()
    } catch (err) {
      f.setFormError(formatAuthError(err, 'Could not continue. Please try again.'))
      if (step === 'CODE') firstInput.current?.select()
    } finally {
      f.setBusy(false)
    }
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!stage || timedOut) return
    const fd = new FormData(e.currentTarget)
    void perform(async () => {
      switch (stage.step) {
        case 'EMAIL': {
          const email = universityEmailSchema.safeParse(fd.get('email'))
          if (!email.success) return f.setErrors({ email: email.error.issues[0].message })
          await submit('request', { email: email.data })
          return
        }
        case 'CODE': {
          if (!/^\d{6}$/.test(code)) return f.setErrors({ code: 'Enter the six digits from your email.' })
          await submit('verify', { flowId: stage.flowId, code })
          setCode('')
          return
        }
        case 'REGISTER': {
          const parsed = registerSchema.safeParse({
            displayName: fd.get('displayName'),
            password: fd.get('password'),
          })
          if (!parsed.success) return f.setErrors(fieldErrors(parsed.error.issues))
          await register(stage.flowId, parsed.data.displayName, parsed.data.password)
          nav('/account/edit', { replace: true })
          return
        }
        case 'EXISTING': {
          const password = String(fd.get('password') ?? '')
          if (!password) return f.setErrors({ password: 'Enter your current password.' })
          await activate(stage.flowId, password)
          nav(returnToDashboard(loc.state?.from), { replace: true })
        }
      }
    })
  }

  if (user) {
    return (
      <AuthSheet title="Already signed in" subtitle="Your UKHConnect account is active">
        <Link className={spatialPrimaryBtnCls} to="/dashboard">Go to dashboard</Link>
      </AuthSheet>
    )
  }

  if (!stage) {
    return (
      <AuthSheet activeTab="register" title="Join UKHConnect" subtitle="Verify your UKH email">
        {loadError ? (
          <>
            <GlassNotice kind="error">{loadError}</GlassNotice>
            <button type="button" className={spatialPrimaryBtnCls} onClick={retry}>Try again</button>
          </>
        ) : <p role="status">Checking verification status…</p>}
      </AuthSheet>
    )
  }

  const subtitle = stage.step === 'EMAIL'
    ? 'Use the @ukh.edu.krd address assigned to you by the university.'
    : stage.step === 'CODE'
      ? 'Enter the six-digit code sent to ' + stage.maskedEmail
      : 'Verified email · ' + stage.maskedEmail
  const secondary = 'min-h-11 text-xs font-semibold underline underline-offset-4 disabled:no-underline disabled:text-white/70'

  function startOver() {
    clearFeedback()
    setCode('')
    changeEmail()
  }

  return (
    <AuthSheet activeTab="register" title={verificationTitle[stage.step]} subtitle={subtitle}>
      {f.formError && !timedOut && <GlassNotice kind="error">{f.formError}</GlassNotice>}
      {f.info && !timedOut && <GlassNotice kind="success">{f.info}</GlassNotice>}
      {timedOut && (
        <GlassNotice kind="error">
          {step === 'CODE' ? 'This code expired. Request another code.' : 'Verification expired. Verify your email again.'}
        </GlassNotice>
      )}

      {timedOut ? (
        <button type="button" className={spatialPrimaryBtnCls} disabled={f.busy} onClick={startOver}>
          Verify again
        </button>
      ) : stage.step === 'LOGIN' ? (
        <Link className={spatialPrimaryBtnCls} to="/login" state={loc.state}>Log in</Link>
      ) : (
        <form key={step} onSubmit={onSubmit} noValidate aria-busy={f.busy}>
          {step === 'EMAIL' && (
            <GlassField id="email" label="UKH email" error={f.errors.email}>
              <div className="relative">
                <Mail aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
                <input
                  id="email" name="email" type="email" autoComplete="email" required
                  placeholder="student@ukh.edu.krd" maxLength={254} readOnly={f.busy}
                  className={`${spatialInputCls} pl-9.5`}
                  aria-invalid={!!f.errors.email}
                  aria-describedby={f.errors.email ? 'email-error' : undefined}
                />
              </div>
            </GlassField>
          )}
          {step === 'CODE' && (
            <GlassField id="code" label="Verification code" error={f.errors.code}>
              <input
                ref={firstInput} id="code" name="code" type="text" required readOnly={f.busy}
                inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[\s-]/g, ''))}
                className={`${spatialInputCls} text-center font-mono tracking-[0.35em] sm:text-lg`}
                aria-invalid={!!f.errors.code}
                aria-describedby={f.errors.code ? 'code-error code-info' : 'code-info'}
              />
              <p id="code-info" className="mt-2 text-xs text-white/80">
                Expires in <span className="tabular-nums">{codeTime}</span>. Check your junk folder if it’s missing.
              </p>
            </GlassField>
          )}
          {step === 'REGISTER' && (
            <GlassField id="displayName" label="Display name" error={f.errors.displayName}>
              <div className="relative">
                <UserIcon aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
                <input
                  ref={firstInput} id="displayName" name="displayName" required readOnly={f.busy}
                  maxLength={MAX_DISPLAY_NAME_LENGTH} autoComplete="nickname" placeholder="e.g. Arya Kareem"
                  className={`${spatialInputCls} pl-9.5`}
                  aria-invalid={!!f.errors.displayName}
                  aria-describedby={f.errors.displayName ? 'displayName-error' : undefined}
                />
              </div>
            </GlassField>
          )}
          {(step === 'REGISTER' || step === 'EXISTING') && (
            <GlassField id="password" label={step === 'EXISTING' ? 'Current password' : 'Password (min. 8 characters)'} error={f.errors.password}>
              <div className="relative">
                <Lock aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
                <input
                  ref={step === 'EXISTING' ? firstInput : undefined}
                  id="password" name="password" type="password" required readOnly={f.busy}
                  autoComplete={step === 'EXISTING' ? 'current-password' : 'new-password'}
                  className={`${spatialInputCls} pl-9.5`}
                  aria-invalid={!!f.errors.password}
                  aria-describedby={f.errors.password ? 'password-error' : undefined}
                />
              </div>
            </GlassField>
          )}
          <button type="submit" className={spatialPrimaryBtnCls} disabled={f.busy}>
            {f.busy ? 'Please wait…' : {
              EMAIL: 'Send verification code',
              CODE: 'Verify email',
              REGISTER: 'Create account',
              EXISTING: 'Verify and log in',
            }[stage.step]}
          </button>
        </form>
      )}

      {stage.step !== 'EMAIL' && !timedOut && (
        <div className="mt-2 flex flex-wrap justify-between gap-x-2">
          <button type="button" className={secondary} disabled={f.busy} onClick={startOver}>
            Change email
          </button>
          {stage.step === 'CODE' && (
            <button type="button" className={secondary} disabled={f.busy || resend > 0}
              onClick={() => void perform(async () => {
                await submit('resend', { flowId: stage.flowId })
                setCode('')
                f.setInfo('New code sent. Use the latest email.')
                firstInput.current?.focus()
              })}>
              {resend > 0 ? 'Resend in ' + resend + 's' : 'Resend code'}
            </button>
          )}
        </div>
      )}

      {step === 'EXISTING' && !timedOut && (
        <p className="mt-3 text-xs text-white/80">
          If you don’t know the current password, contact the UKH Connect team for help verifying your account.
        </p>
      )}

      {step === 'EMAIL' && (
        <p className="mt-5 text-center text-xs text-white/80">
          Already registered?{' '}
          <Link className="font-semibold text-white hover:underline" to="/login" state={loc.state}>Log in</Link>
        </p>
      )}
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
