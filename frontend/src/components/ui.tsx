import type { HTMLAttributes, ReactNode } from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'

export const inputCls =
  'w-full min-h-[44px] sm:min-h-[38px] rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs transition duration-150 hover:border-slate-300 focus:border-brand-600 focus:bg-white focus:outline-none focus:ring-3 focus:ring-brand-500/15 aria-[invalid=true]:border-red-500 aria-[invalid=true]:ring-red-500/15'

export const btnCls =
  'inline-flex min-h-[44px] sm:min-h-[38px] items-center justify-center gap-1.5 font-semibold rounded-xl bg-navy-950 text-white px-4 py-2 text-sm shadow-[0_6px_16px_-6px_rgba(7,19,40,0.45)] hover:bg-navy-800 hover:shadow-[0_10px_20px_-6px_rgba(7,19,40,0.5)] active:scale-[0.99] transition-all duration-150 disabled:opacity-50 disabled:pointer-events-none cursor-pointer'

export const secondaryBtnCls =
  'inline-flex min-h-[40px] sm:min-h-[32px] items-center justify-center gap-1.5 font-medium rounded-xl border border-slate-200/90 bg-white/95 text-slate-700 px-3.5 py-1.5 text-xs shadow-2xs hover:border-slate-300 hover:bg-white hover:text-slate-950 active:scale-[0.99] transition-all duration-150 disabled:opacity-50 disabled:pointer-events-none cursor-pointer'

export const cardCls =
  'rounded-2xl border border-slate-200/80 bg-white/95 shadow-[0_4px_20px_-8px_rgba(7,19,40,0.08),0_1px_3px_rgba(7,19,40,0.04)] transition-shadow duration-200'

export function Field({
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
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-slate-700">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}

export function Notice({
  kind,
  children,
}: {
  kind: 'error' | 'success'
  children: ReactNode
}) {
  const isError = kind === 'error'
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`mb-4 flex items-start gap-2.5 rounded-xl border p-3.5 text-xs font-medium leading-relaxed sm:text-[13px] ${
        isError
          ? 'border-red-200/90 bg-red-50/90 text-red-800'
          : 'border-emerald-200/90 bg-emerald-50/90 text-emerald-800'
      }`}
    >
      {isError ? (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
      ) : (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
      )}
      <div className="flex-1">{children}</div>
    </div>
  )
}

/* Refined Card Primitives */
export function Card({ className = '', children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`rounded-2xl border border-slate-200/80 bg-white text-slate-900 shadow-xs ${className}`}
      {...props}
    >
      {children}
    </div>
  )
}

export function CardHeader({ className = '', children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`flex flex-col space-y-1.5 p-5 ${className}`} {...props}>
      {children}
    </div>
  )
}

export function CardTitle({ className = '', children, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={`font-semibold tracking-tight text-slate-900 leading-none ${className}`} {...props}>
      {children}
    </h3>
  )
}

export function CardDescription({ className = '', children, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={`text-xs text-slate-500 leading-relaxed ${className}`} {...props}>
      {children}
    </p>
  )
}

export function CardContent({ className = '', children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`p-5 pt-0 ${className}`} {...props}>
      {children}
    </div>
  )
}

export function CardFooter({ className = '', children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`flex items-center p-5 pt-0 ${className}`} {...props}>
      {children}
    </div>
  )
}

/* Refined Badge */
export function Badge({
  variant = 'default',
  className = '',
  children,
}: {
  variant?: 'default' | 'secondary' | 'outline' | 'success' | 'warning' | 'destructive'
  className?: string
  children: ReactNode
}) {
  const variants = {
    default: 'bg-navy-950 text-white hover:bg-navy-800',
    secondary: 'bg-slate-100 text-slate-900 hover:bg-slate-200',
    outline: 'border border-slate-200 text-slate-700',
    success: 'border border-emerald-200 bg-emerald-50 text-emerald-800',
    warning: 'border border-amber-200 bg-amber-50 text-amber-900',
    destructive: 'border border-red-200 bg-red-50 text-red-700',
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${variants[variant]} ${className}`}
    >
      {children}
    </span>
  )
}
