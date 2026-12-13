import { apiRequest } from '../api'
import type { AcademicDay } from './types'

export interface RoomAvailability {
  room: string
  building: string
  freeNow: boolean
  freeUntil: string | null
  freeMinutes: number | null
  nextModule: string | null
  occupiedUntil: string | null
  currentModule: string | null
}

export interface FreeRoomsResponse {
  day: AcademicDay
  time: string
  termLabel: string
  todayDate?: string
  inActiveTerm?: boolean
  holidayToday?: boolean
  freeCount: number
  occupiedCount: number
  buildings: string[]
  rooms: RoomAvailability[]
}

export const BUILDING_LABELS: Record<string, string> = {
  B: 'B Wing',
  F: 'F Floor',
  G: 'G Floor',
  S: 'S Floor',
  T: 'T Floor',
  W: 'W Wing',
}

export function fetchFreeRooms(
  params: { day?: string; time?: string } = {},
  signal?: AbortSignal,
): Promise<FreeRoomsResponse> {
  const qs = new URLSearchParams()
  if (params.day) qs.set('day', params.day)
  if (params.time) qs.set('time', params.time)
  const query = qs.toString()
  return apiRequest<FreeRoomsResponse>(
    query ? `/api/schedules/rooms/free?${query}` : '/api/schedules/rooms/free',
    { signal },
  )
}

export function formatFreeDuration(minutes: number | null): string {
  if (minutes === null) return 'Free rest of day'
  if (minutes < 60) return `${minutes} min free`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m === 0 ? `${h}h free` : `${h}h ${m}m free`
}
