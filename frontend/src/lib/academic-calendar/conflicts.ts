import type { AcademicEvent, EventConflictInfo } from './types'

const ESTIMATED_STUDY_GROUP_MS = 60 * 60 * 1000

/**
 * Detects scheduling conflicts across unified academic events, distinguishing:
 * - `confirmed`: overlapping known intervals, or an event starting inside another confirmed interval.
 * - `possible`: an event starting within an estimated 60-minute window after an unknown-duration study group.
 * Ignores cancelled/archived events and non-overlapping adjacent intervals (`a.endMs === b.startMs`).
 */
export function detectAcademicConflicts(
  events: readonly AcademicEvent[],
): Map<string, EventConflictInfo> {
  const map = new Map<string, EventConflictInfo>()
  const active = events.filter((e) => e.status !== 'cancelled' && e.status !== 'archived')

  const byDate = new Map<string, AcademicEvent[]>()
  for (const e of active) {
    const list = byDate.get(e.dateIso) ?? []
    list.push(e)
    byDate.set(e.dateIso, list)
  }

  const record = (id: string, otherId: string, kind: 'confirmed' | 'possible') => {
    const existing = map.get(id)
    if (!existing) {
      map.set(id, { kind, withIds: [otherId] })
      return
    }
    if (!existing.withIds.includes(otherId)) {
      existing.withIds.push(otherId)
    }
    if (kind === 'confirmed') {
      existing.kind = 'confirmed'
    }
  }

  for (const list of byDate.values()) {
    list.sort((a, b) => a.startMs - b.startMs || a.id.localeCompare(b.id))
    for (let i = 0; i < list.length; i++) {
      const a = list[i]
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]

        // Case 1: Both have confirmed end times
        if (a.endMs !== null && b.endMs !== null) {
          if (b.startMs < a.endMs) {
            record(a.id, b.id, 'confirmed')
            record(b.id, a.id, 'confirmed')
          } else {
            break
          }
          continue
        }

        // Case 2: Exact same start time -> confirmed overlap
        if (b.startMs === a.startMs) {
          record(a.id, b.id, 'confirmed')
          record(b.id, a.id, 'confirmed')
          continue
        }

        // Case 3: `a` has confirmed end time, `b` has unknown duration -> confirmed if b starts before a ends
        if (a.endMs !== null && b.endMs === null) {
          if (b.startMs < a.endMs) {
            record(a.id, b.id, 'confirmed')
            record(b.id, a.id, 'confirmed')
          }
          continue
        }

        // Case 4: `a` has unknown duration -> possible overlap if `b` starts within 60 minutes of `a`
        if (a.endMs === null && b.startMs < a.startMs + ESTIMATED_STUDY_GROUP_MS) {
          record(a.id, b.id, 'possible')
          record(b.id, a.id, 'possible')
        }
      }
    }
  }

  return map
}
