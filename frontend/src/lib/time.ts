export const TIMEZONE = 'Asia/Baghdad'
export const BAGHDAD_OFFSET = '+03:00'

/** Format a timestamp for display in Asia/Baghdad, clearly labelled. */
export function formatBaghdad(iso: string): string {
  const s = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIMEZONE,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso))
  return `${s} (Asia/Baghdad)`
}

/**
 * Converts a `datetime-local` wall-clock string (`YYYY-MM-DDTHH:mm`) or ISO string
 * into an explicit ISO-8601 timestamp anchored to Asia/Baghdad (`+03:00`),
 * preventing browser host timezone drift (P3 Risk R9, NFR-04).
 */
export function baghdadInputToIso(raw: string): string {
  const trimmed = raw.trim()
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:00${BAGHDAD_OFFSET}`
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}${BAGHDAD_OFFSET}`
  }
  return trimmed
}

/** Formats an ISO timestamp as `YYYY-MM-DDTHH:mm` in Asia/Baghdad wall time for `datetime-local` inputs. */
export function isoToBaghdadInput(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return ''
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  const hour = get('hour') === '24' ? '00' : get('hour')
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`
}
