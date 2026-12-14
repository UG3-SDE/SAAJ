import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import FreeRoomsPanel from '../src/components/schedules/FreeRoomsPanel'
import { formatFreeDuration, type FreeRoomsResponse } from '../src/lib/schedules'

const mocks = vi.hoisted(() => ({
  fetchFreeRooms: vi.fn(),
}))

vi.mock('../src/lib/schedules', async (original) => ({
  ...(await original<typeof import('../src/lib/schedules')>()),
  fetchFreeRooms: mocks.fetchFreeRooms,
}))

const sampleResponse: FreeRoomsResponse = {
  day: 'Sun',
  time: '11:00',
  termLabel: 'AY26-27 Semester I (V-08)',
  freeCount: 2,
  occupiedCount: 1,
  buildings: ['F', 'S'],
  rooms: [
    {
      room: 'F14',
      building: 'F',
      freeNow: true,
      freeUntil: '13:00',
      freeMinutes: 120,
      nextModule: 'CSE301 · Software Engineering',
      occupiedUntil: null,
      currentModule: null,
    },
    {
      room: 'F21',
      building: 'F',
      freeNow: true,
      freeUntil: null,
      freeMinutes: null,
      nextModule: null,
      occupiedUntil: null,
      currentModule: null,
    },
    {
      room: 'S16',
      building: 'S',
      freeNow: false,
      freeUntil: null,
      freeMinutes: null,
      nextModule: null,
      occupiedUntil: '12:30',
      currentModule: 'CSE109 · Digital Logic',
    },
  ],
}

beforeEach(() => {
  mocks.fetchFreeRooms.mockReset()
  mocks.fetchFreeRooms.mockResolvedValue(sampleResponse)
})

describe('FreeRoomsPanel', () => {
  it('formats free durations cleanly', () => {
    expect(formatFreeDuration(null)).toBe('Free rest of day')
    expect(formatFreeDuration(45)).toBe('45 min free')
    expect(formatFreeDuration(120)).toBe('2h free')
    expect(formatFreeDuration(150)).toBe('2h 30m free')
  })

  it('displays free rooms, filters by floor/search, toggles occupied rooms, and launches planner with room prefilled', async () => {
    const onPlanInRoom = vi.fn()
    render(<FreeRoomsPanel onPlanInRoom={onPlanInRoom} />)

    expect(await screen.findByText('F14')).toBeVisible()
    expect(screen.getByText(/Free until 13:00 \(2h free\)/i)).toBeVisible()
    expect(screen.getByText('F21')).toBeVisible()
    expect(screen.getByText('Free for the rest of the day')).toBeVisible()

    // Click "Plan study group here" on F14
    const planButtons = screen.getAllByRole('button', { name: /Plan study group here/i })
    fireEvent.click(planButtons[0])
    expect(onPlanInRoom).toHaveBeenCalledWith('Room F14')

    // Reveal occupied rooms
    fireEvent.click(screen.getByRole('button', { name: /Show 1 occupied rooms/i }))
    expect(screen.getByText('S16')).toBeVisible()
    expect(screen.getByText('Free at 12:30')).toBeVisible()

    // Filter by room search
    fireEvent.change(screen.getByLabelText('Find Room'), { target: { value: 'F21' } })
    expect(screen.queryByText('F14')).toBeNull()
    expect(screen.getByText('F21')).toBeVisible()
  })

  it('shows an error state with Retry when the free-rooms API fails', async () => {
    mocks.fetchFreeRooms.mockRejectedValueOnce(new Error('Service unavailable'))
    render(<FreeRoomsPanel onPlanInRoom={vi.fn()} />)

    expect(await screen.findByText('Service unavailable')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible()
  })

  it('filters by minimum free duration window and shows holiday notice when holidayToday is true', async () => {
    mocks.fetchFreeRooms.mockResolvedValueOnce({
      ...sampleResponse,
      todayDate: '2026-12-25',
      holidayToday: true,
      inActiveTerm: false,
      rooms: [
        { ...sampleResponse.rooms[0], room: 'F14', freeMinutes: 30 },
        { ...sampleResponse.rooms[1], room: 'F21', freeMinutes: null },
      ],
    })
    render(<FreeRoomsPanel onPlanInRoom={vi.fn()} />)

    expect(await screen.findByText(/UKH Recognised Holiday/i)).toBeVisible()
    expect(screen.getByText('F14')).toBeVisible()
    expect(screen.getByText('F21')).toBeVisible()

    // Require 60+ min -> F14 (30 min) is filtered out, F21 (rest of day) stays
    fireEvent.change(screen.getByLabelText(/Min window/i), { target: { value: '60' } })
    expect(screen.queryByText('F14')).toBeNull()
    expect(screen.getByText('F21')).toBeVisible()
  })
})
