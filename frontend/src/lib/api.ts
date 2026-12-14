/**
 * Centralized, strongly typed same-origin REST client for the Spring Boot backend.
 * Uses HTTP-only session cookies (`credentials: 'same-origin'`) and server-backed CSRF tokens.
 * Never connects directly to PostgreSQL or external BaaS endpoints.
 */

export interface ProblemDetailPayload {
  type?: string
  title?: string
  status?: number
  detail?: string
}

export class ApiError extends Error {
  readonly status: number
  readonly title?: string

  constructor(status: number, message: string, title?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.title = title
  }
}

interface CsrfTokenPayload {
  token: string
  headerName: string
  parameterName: string
}

export interface PageResponse<T> {
  items: T[]
  hasMore: boolean
}

let cachedCsrf: Promise<CsrfTokenPayload> | null = null
let unauthorizedListener: (() => void) | null = null

export function setUnauthorizedListener(listener: (() => void) | null): void {
  unauthorizedListener = listener
}

export function invalidateCsrfToken(): void {
  cachedCsrf = null
}

async function getCsrfToken(signal?: AbortSignal): Promise<CsrfTokenPayload> {
  if (!cachedCsrf) {
    cachedCsrf = fetch('/api/auth/csrf', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new ApiError(res.status, 'Unable to initialize a secure session token.')
        }
        return (await res.json()) as CsrfTokenPayload
      })
      .catch((err) => {
        cachedCsrf = null
        throw err
      })
  }
  return cachedCsrf
}

function defaultStatusMessage(status: number): string {
  switch (status) {
    case 400:
      return 'Please check your input and try again.'
    case 401:
      return 'Your session has expired. Please log in again.'
    case 403:
      return 'You do not have permission to perform this action.'
    case 404:
      return 'The requested item was not found.'
    case 409:
      return 'This action conflicts with the current state.'
    case 429:
      return 'Too many attempts. Please wait a minute and try again.'
    default:
      return 'Something went wrong on the server. Please try again.'
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
  suppressUnauthorizedEvent?: boolean
}

export async function apiRequest<T = void>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const method = options.method ?? 'GET'
  const isMutation = method !== 'GET'

  const headers: Record<string, string> = {
    Accept: 'application/json, application/problem+json',
  }

  if (isMutation) {
    const csrf = await getCsrfToken(options.signal)
    headers[csrf.headerName || 'X-CSRF-TOKEN'] = csrf.token
  }

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  let response: Response
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    throw new ApiError(
      0,
      'Unable to reach the UKHConnect server right now. Check your connection and try again.',
    )
  }

  if (!response.ok) {
    if (response.status === 403 && isMutation) {
      // Clear stale CSRF token so a subsequent user retry acquires a fresh token (no automatic write replay).
      invalidateCsrfToken()
    }
    if (response.status === 401 && !options.suppressUnauthorizedEvent) {
      invalidateCsrfToken()
      unauthorizedListener?.()
    }

    let detail = ''
    let title: string | undefined
    const contentType = response.headers.get('content-type') ?? ''
    if (contentType.includes('json')) {
      try {
        const payload = (await response.json()) as ProblemDetailPayload
        detail = payload.detail?.trim() ?? ''
        title = payload.title
      } catch {
        detail = ''
      }
    }
    throw new ApiError(response.status, detail || defaultStatusMessage(response.status), title)
  }

  if (response.status === 204 || response.status === 202) {
    return undefined as T
  }

  const text = await response.text()
  if (!text) {
    return undefined as T
  }
  return JSON.parse(text) as T
}

/** Collect the bounded pages used by the existing client-side directory filters. */
export async function collectPages<T>(path: string, options: Pick<RequestOptions, 'signal'> = {}): Promise<T[]> {
  const rows: T[] = []
  const separator = path.includes('?') ? '&' : '?'
  for (let page = 0; ; page++) {
    const url = page === 0 ? path : `${path}${separator}page=${page}`
    const result = await apiRequest<PageResponse<T>>(url, options)
    rows.push(...result.items)
    if (!result.hasMore) return rows
  }
}

export function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.message) {
    return err.message
  }
  if (err instanceof Error && err.message) {
    return err.message
  }
  return fallback
}
