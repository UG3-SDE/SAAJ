import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ProposeClubModal from '../src/components/ProposeClubModal'
import QuickSearchModal from '../src/components/QuickSearchModal'
import CalendarGrid from '../src/components/academic-calendar/CalendarGrid'
import type { AcademicEvent } from '../src/lib/academic-calendar'

vi.mock('../src/lib/clubRequests', () => ({
  listMyClubRequests: vi.fn().mockResolvedValue([]),
  submitClubRequest: vi.fn(),
}))

vi.mock('../src/lib/clubs', () => ({
  listClubs: vi.fn().mockResolvedValue([]),
}))

vi.mock('../src/lib/schedules', async (original) => ({
  ...(await original<typeof import('../src/lib/schedules')>()),
  fetchSchedules: vi.fn().mockResolvedValue({ items: [], hasMore: false }),
}))

vi.mock('../src/lib/studyGroups', async (original) => ({
  ...(await original<typeof import('../src/lib/studyGroups')>()),
  searchStudyGroups: vi.fn().mockResolvedValue([]),
}))

beforeEach(() => {
  document.body.innerHTML = ''
  Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true })
})

describe('ModalPortal & keyboard focus trapping', () => {
  it('portals ProposeClubModal to document.body outside glass-surface ancestors and traps Tab', async () => {
    const onClose = vi.fn()
    render(
      <MemoryRouter>
        <main className="glass-surface" data-testid="glass-parent">
          <ProposeClubModal open={true} onClose={onClose} />
        </main>
      </MemoryRouter>,
    )

    const dialog = await screen.findByRole('dialog', { name: /Propose a Campus Club/i })
    const glassParent = screen.getByTestId('glass-parent')
    const modalRoot = document.getElementById('ukh-modal-root')

    // Must NOT be nested inside glass-surface (which has backdrop-filter)
    expect(glassParent.contains(dialog)).toBe(false)
    expect(modalRoot).not.toBeNull()
    expect(modalRoot!.contains(dialog)).toBe(true)

    // Initial focus moves inside dialog
    expect(dialog.contains(document.activeElement)).toBe(true)

    // Shift+Tab from first focusable wraps to last focusable inside dialog
    const closeBtn = screen.getByRole('button', { name: 'Close proposal form' })
    const submitBtn = screen.getByRole('button', { name: 'Submit Proposal' })
    closeBtn.focus()
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(submitBtn)

    // Tab from last focusable wraps back to first focusable inside dialog
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(closeBtn)

    // Escape invokes onClose
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('portals QuickSearchModal to document.body and traps Tab focus inside dialog', async () => {
    const onClose = vi.fn()
    render(
      <MemoryRouter>
        <header className="relative z-20" data-testid="nav-header">
          <QuickSearchModal open={true} onClose={onClose} />
        </header>
      </MemoryRouter>,
    )

    const dialog = await screen.findByRole('dialog', { name: 'Quick campus search' })
    expect(screen.getByTestId('nav-header').contains(dialog)).toBe(false)
    expect(document.getElementById('ukh-modal-root')!.contains(dialog)).toBe(true)

    const searchInput = screen.getByLabelText('Search campus')
    expect(document.activeElement).toBe(searchInput)

    // Shift+Tab on first focusable wraps to the last focusable button inside dialog
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(dialog.contains(document.activeElement)).toBe(true)
    expect(document.activeElement).not.toBe(searchInput)
  })
})

describe('Mobile Week view in CalendarGrid', () => {
  const sampleEvent: AcademicEvent = {
    id: 'lec-1-2026-10-03',
    sourceId: '1',
    sourceType: 'lecture-session',
    category: 'lecture',
    title: 'Software Engineering',
    moduleCode: 'CSE301',
    dateIso: '2026-10-03',
    startTime: '09:00',
    endTime: '10:30',
    startMs: Date.parse('2026-10-03T09:00:00+03:00'),
    endMs: Date.parse('2026-10-03T10:30:00+03:00'),
    location: 'F14',
    status: 'upcoming',
    durationCertainty: 'confirmed',
    provisional: false,
    href: '/schedules',
    meta: { instructor: 'Dr. Alan', departmentCode: 'CSE', level: 'UG3', major: 'SE Sec1' },
  }

  it('renders mobile 7-day selector ribbon and stacked cards without a horizontal desktop table', () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true })

    render(
      <CalendarGrid
        view="week"
        anchorDateIso="2026-10-03"
        todayIso="2026-10-03"
        events={[sampleEvent]}
        conflicts={new Map()}
        holidays={[]}
        onSelectEvent={vi.fn()}
        onSelectDay={vi.fn()}
      />,
    )

    expect(screen.getByLabelText('Weekly schedule')).toBeVisible()
    expect(screen.getByRole('button', { name: /All 7 days/i })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/Software Engineering/i)).toBeVisible()

    // Select Sunday (2026-10-04) -> hides Saturday's lecture, shows empty Sunday
    fireEvent.click(screen.getByRole('button', { name: /Su\s*4/i }))
    expect(screen.queryByText(/Software Engineering/i)).toBeNull()

    // Tap "All 7 days" -> Saturday's lecture reappears
    fireEvent.click(screen.getByRole('button', { name: /All 7 days/i }))
    expect(screen.getByText(/Software Engineering/i)).toBeVisible()
  })
})
