import { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Clock, DoorOpen, Search, Sparkles } from 'lucide-react'
import { Loading } from '../ProtectedRoute'
import { Notice, btnCls, inputCls } from '../ui'
import { extractErrorMessage } from '../../lib/api'
import {
  ACADEMIC_DAYS,
  BUILDING_LABELS,
  DAY_LABELS,
  fetchFreeRooms,
  formatFreeDuration,
  getTodayAcademicDay,
  type FreeRoomsResponse,
} from '../../lib/schedules'

interface FreeRoomsPanelProps {
  onPlanInRoom: (roomLabel: string) => void
}

const TIME_PRESETS = ['09:00', '11:00', '13:00', '15:00', '17:00']

function currentBaghdadTimeString(): string {
  const b = new Date(Date.now() + 3 * 60 * 60 * 1000)
  return `${String(b.getUTCHours()).padStart(2, '0')}:${String(b.getUTCMinutes()).padStart(2, '0')}`
}

export default function FreeRoomsPanel({ onPlanInRoom }: FreeRoomsPanelProps) {
  const today = useMemo(() => getTodayAcademicDay(), [])
  const [selectedDay, setSelectedDay] = useState<string>(today ?? 'Sat')
  const [selectedTime, setSelectedTime] = useState<string>(() =>
    today ? currentBaghdadTimeString() : '09:00',
  )
  const [buildingFilter, setBuildingFilter] = useState<string>('')
  const [minDuration, setMinDuration] = useState<number>(0)
  const [roomSearch, setRoomSearch] = useState<string>('')
  const [showOccupied, setShowOccupied] = useState(false)

  const [data, setData] = useState<FreeRoomsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadRooms = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true)
      setError('')
      try {
        const res = await fetchFreeRooms({ day: selectedDay, time: selectedTime }, signal)
        if (!signal?.aborted) setData(res)
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (!signal?.aborted) {
          setError(extractErrorMessage(err, 'Could not load classroom availability.'))
        }
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [selectedDay, selectedTime],
  )

  useEffect(() => {
    const controller = new AbortController()
    loadRooms(controller.signal)
    return () => controller.abort()
  }, [loadRooms])

  function handleJumpToNow() {
    const nowDay = getTodayAcademicDay()
    setSelectedDay(nowDay ?? 'Sat')
    setSelectedTime(nowDay ? currentBaghdadTimeString() : '09:00')
  }

  const filteredRooms = useMemo(() => {
    if (!data) return { free: [], occupied: [] }
    const q = roomSearch.trim().toLowerCase()
    const matches = data.rooms.filter((r) => {
      if (buildingFilter && r.building !== buildingFilter) return false
      if (q && !r.room.toLowerCase().includes(q)) return false
      return true
    })
    return {
      free: matches.filter(
        (r) => r.freeNow && (minDuration === 0 || r.freeMinutes === null || r.freeMinutes >= minDuration),
      ),
      occupied: matches.filter((r) => !r.freeNow),
    }
  }, [data, buildingFilter, roomSearch, minDuration])

  return (
    <div className="mt-4">
      {/* Controls */}
      <section
        aria-label="Free room filters"
        className="glass-surface-subtle rounded-2xl p-4"
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="free-room-day" className="block text-xs font-semibold text-slate-700">
              Academic Day
            </label>
            <select
              id="free-room-day"
              value={selectedDay}
              onChange={(e) => setSelectedDay(e.target.value)}
              className={inputCls}
            >
              {ACADEMIC_DAYS.map((d) => (
                <option key={d} value={d}>
                  {DAY_LABELS[d]}
                  {d === today ? ' (Today)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="free-room-time" className="block text-xs font-semibold text-slate-700">
              Time (Asia/Baghdad)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="free-room-time"
                type="time"
                value={selectedTime}
                onChange={(e) => setSelectedTime(e.target.value)}
                className={inputCls}
              />
              <button
                type="button"
                onClick={handleJumpToNow}
                className="shrink-0 cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-100"
              >
                Now
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="free-room-building" className="block text-xs font-semibold text-slate-700">
              Floor / Wing
            </label>
            <select
              id="free-room-building"
              value={buildingFilter}
              onChange={(e) => setBuildingFilter(e.target.value)}
              className={inputCls}
            >
              <option value="">All floors &amp; wings ({data?.buildings.length ?? 6})</option>
              {(data?.buildings ?? []).map((b) => (
                <option key={b} value={b}>
                  {BUILDING_LABELS[b] ?? `${b} Wing`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="free-room-search" className="block text-xs font-semibold text-slate-700">
              Find Room
            </label>
            <div className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                id="free-room-search"
                type="search"
                placeholder="e.g. F14, S16, W19…"
                value={roomSearch}
                onChange={(e) => setRoomSearch(e.target.value)}
                className={`${inputCls} pl-9`}
              />
            </div>
          </div>
        </div>

        {/* Quick time presets + minimum free duration filter */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick times">
            <span className="text-xs font-medium text-slate-500">Quick time:</span>
            {TIME_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setSelectedTime(preset)}
                aria-pressed={selectedTime === preset}
                className={`cursor-pointer rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                  selectedTime === preset
                    ? 'bg-navy-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="free-room-duration" className="text-xs font-medium text-slate-600">
              Min window:
            </label>
            <select
              id="free-room-duration"
              value={minDuration}
              onChange={(e) => setMinDuration(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-white/80 px-2 py-1 text-xs font-semibold text-navy-950"
            >
              <option value={0}>Any duration</option>
              <option value={30}>30+ min</option>
              <option value={60}>60+ min</option>
              <option value={90}>90+ min</option>
              <option value={120}>2+ hours</option>
            </select>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-slate-600">
          Based on weekly scheduled lectures only — does not reflect live physical occupancy,
          ad-hoc room bookings, or guarantee classroom access.
        </p>
      </section>

      {data && (data.holidayToday || data.inActiveTerm === false) && (
        <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-950">
          {data.holidayToday
            ? `Today (${data.todayDate}) is a UKH Recognised Holiday. Regular lectures are not running, and campus buildings may have restricted access.`
            : `Today (${data.todayDate}) is outside regular ${data.termLabel} teaching dates. Weekly lecture schedules shown below may not reflect current campus occupancy.`}
        </div>
      )}

      {/* Results */}
      {error ? (
        <div className="mt-4">
          <Notice kind="error">{error}</Notice>
          <button type="button" className={btnCls} onClick={() => loadRooms()}>
            Try again
          </button>
        </div>
      ) : loading && !data ? (
        <div className="mt-6">
          <Loading label="Checking classroom availability…" />
        </div>
      ) : data ? (
        <>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <p>
              <strong className="text-emerald-700">{filteredRooms.free.length}</strong>{' '}
              {filteredRooms.free.length === 1 ? 'room' : 'rooms'} free on{' '}
              <strong className="text-slate-900">{DAY_LABELS[data.day]}</strong> at{' '}
              <strong className="text-slate-900">{data.time}</strong> ·{' '}
              <strong className="text-slate-900">{filteredRooms.occupied.length}</strong> in lecture
            </p>
            {filteredRooms.occupied.length > 0 && (
              <button
                type="button"
                onClick={() => setShowOccupied((v) => !v)}
                className="cursor-pointer font-semibold text-brand-700 hover:underline"
              >
                {showOccupied
                  ? 'Hide occupied rooms'
                  : `Show ${filteredRooms.occupied.length} occupied rooms`}
              </button>
            )}
          </div>

          {filteredRooms.free.length === 0 ? (
            <div className="glass-surface-subtle mt-4 rounded-2xl border-dashed border-slate-300/80 p-8 text-center">
              <DoorOpen size={28} className="mx-auto text-slate-400" />
              <p className="mt-3 font-semibold text-navy-900">No free rooms match this filter</p>
              <p className="mt-1 text-sm text-slate-500">
                Try another time slot or clear your floor/room filter.
              </p>
            </div>
          ) : (
            <ul
              aria-label="Free classrooms"
              className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            >
              {filteredRooms.free.map((room) => (
                <li
                  key={room.room}
                  className="glass-surface-subtle flex flex-col justify-between rounded-2xl border-emerald-200/80 p-3.5 transition hover:border-emerald-400 hover:bg-white/80"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-bold text-navy-900">{room.room}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                        <CheckCircle2 size={11} />
                        Free
                      </span>
                    </div>
                    <p className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <Clock size={12} />
                      {room.freeUntil
                        ? `Free until ${room.freeUntil} (${formatFreeDuration(room.freeMinutes)})`
                        : 'Free for the rest of the day'}
                    </p>
                    {room.nextModule && (
                      <p className="mt-1 truncate text-[11px] text-slate-500" title={room.nextModule}>
                        Next: {room.nextModule}
                      </p>
                    )}
                  </div>
                  <div className="mt-3 border-t border-slate-100 pt-2">
                    <button
                      type="button"
                      onClick={() => onPlanInRoom(`Room ${room.room}`)}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-brand-700 hover:underline"
                    >
                      <Sparkles size={11} />
                      Plan study group here
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {showOccupied && filteredRooms.occupied.length > 0 && (
            <section className="mt-6" aria-label="Occupied classrooms">
              <h2 className="mb-2.5 text-sm font-bold text-navy-900">
                Currently in Lecture ({filteredRooms.occupied.length})
              </h2>
              <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredRooms.occupied.map((room) => (
                  <li
                    key={room.room}
                    className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{room.room}</span>
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        Free at {room.occupiedUntil}
                      </span>
                    </div>
                    {room.currentModule && (
                      <p className="mt-1.5 truncate text-[11px] text-slate-600" title={room.currentModule}>
                        {room.currentModule}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : null}
    </div>
  )
}
