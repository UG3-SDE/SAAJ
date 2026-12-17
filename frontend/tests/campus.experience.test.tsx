import { descentMesh } from '../src/campus/descent'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from '../src/App'
import { AuthProvider } from '../src/lib/auth'
import { CampusDirector, transitionFrame } from '../src/campus/director'
import { PHOTO_LAYERS } from '../src/campus/shots'

function renderApp(initialEntries: string[] = ['/']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('UKHConnect Unified Photorealistic Campus Experience', () => {
  afterEach(() => vi.restoreAllMocks())

  it('renders unified photographic landing with no 3D/Photo toggle, perspective selector, and overview modal', async () => {
    renderApp(['/'])

    expect(await screen.findByText('UKHConnect')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Where UKH comes together/i })).toBeInTheDocument()

    // Ensure no separate 3D/Photo mode toggle exists anywhere
    expect(screen.queryByRole('button', { name: /^3D$/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Photo$/i })).not.toBeInTheDocument()

    // Landing stays on the top (aerial) view with no camera perspective switcher
    expect(screen.queryByRole('group', { name: /Campus camera perspectives/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Aerial' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Courtyard' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'East Wing' })).not.toBeInTheDocument()

    // Open and close Campus overview sheet
    await userEvent.click(screen.getByRole('button', { name: /Campus overview/i }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('Student Clubs & Communities')).toBeInTheDocument()
    const close = screen.getByRole('button', { name: 'Close campus overview' })
    expect(close).toHaveFocus()
    await userEvent.tab({ shift: true })
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
    await userEvent.tab()
    expect(close).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: /Campus overview/i })).toHaveFocus()
  })

  it('transitions from Landing to Login, switches seamlessly to Sign up, validates, and returns to campus', async () => {
    renderApp(['/'])

    const loginLinks = await screen.findAllByRole('link', { name: 'Log in' })
    await userEvent.click(loginLinks[0])

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()

    // Click wrapper to fast-forward arrival if still in flight, then validate empty submit
    await userEvent.click(screen.getByRole('heading', { name: 'Welcome back' }))
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }))
    const loginAlerts = await screen.findAllByRole('alert')
    expect(loginAlerts.length).toBeGreaterThan(0)

    // Switch seamlessly to Sign up without leaving the entrance view
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json({
      step: 'EMAIL', maskedEmail: '', flowId: '', resendSeconds: 0, expiresSeconds: 0,
    }))
    await userEvent.click(screen.getByRole('tab', { name: 'Sign up' }))
    expect(await screen.findByRole('heading', { name: 'Join UKHConnect' })).toBeInTheDocument()

    await userEvent.click(await screen.findByRole('button', { name: 'Send verification code' }))
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument()
    expect(screen.queryByLabelText('Display name')).not.toBeInTheDocument()

    // Return to aerial campus overview
    await userEvent.click(screen.getByRole('link', { name: /Back to campus/i }))
    expect(await screen.findByRole('heading', { name: /Where UKH comes together/i })).toBeInTheDocument()
  })

  it('supports Escape key to return from Login to Landing', async () => {
    renderApp(['/login'])
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()

    await userEvent.keyboard('{Escape}')
    expect(await screen.findByRole('heading', { name: /Where UKH comes together/i })).toBeInTheDocument()
  })
})

describe('CampusDirector portal-anchored camera choreography', () => {
  it('projects one continuous descent without a full-screen photo overlay', () => {
    expect(PHOTO_LAYERS.aerial.src).not.toBe(PHOTO_LAYERS.courtyard.src)
    for (const aspect of [16 / 9, 390 / 557, 1, 2.4]) {
      let last = 0
      for (let i = 0; i <= 100; i++) {
        const p = i / 100
        const frame = transitionFrame('aerial', 'courtyard', p, aspect)
        expect(frame.overlay).toBeNull()
        expect(frame.descent).toBe(p)
        const { rows } = descentMesh(p, aspect)
        const width = rows[5][5].screen[0] - rows[5][2].screen[0]
        expect(width).toBeGreaterThan(0)
        if (i) expect(Math.abs(width - last)).toBeLessThan(.035)
        last = width
        for (const row of rows) {
          expect(row[0].screen[0]).toBeLessThanOrEqual(0)
          expect(row.at(-1)!.screen[0]).toBeGreaterThanOrEqual(1)
          expect(row.every(v => v.screen.every(Number.isFinite))).toBe(true)
        }
      }
      const start = descentMesh(0, aspect).rows
      expect(last).toBeGreaterThan(start[5][5].screen[0] - start[5][2].screen[0])
    }
  })

  it('reverses the descent at the current pose and skips motion when requested', () => {
    const director = new CampusDirector('aerial', false)
    director.goTo('courtyard')
    director.update(1.4)
    const pose = director.frame().descent!
    director.goTo('aerial')
    expect(director.frame().descent).toBe(pose)
    director.update(.2)
    expect(director.frame().descent).toBeLessThan(pose)
    director.setReducedMotion(true)
    expect(director.isFlying).toBe(false)
    director.goTo('courtyard')
    expect(director.frame().base.layer).toBe('courtyard')
    expect(director.frame().descent).toBeUndefined()
  })
  it('flies smoothly through aerial -> approach -> entrance within valid image bounds on desktop and mobile', () => {
    for (const aspect of [16 / 9, 390 / 844]) {
      const seenLayers = new Set<string>()
      for (let i = 0; i <= 100; i++) {
        const p = i / 100
        const f = transitionFrame('aerial', 'entrance', p, aspect)
        seenLayers.add(f.base.layer)
        if (f.overlay) seenLayers.add(f.overlay.layer)

        // Ensure every sampled view stays strictly inside [0, 1] image bounds (no black bars or edge bleed)
        for (const v of [f.base, f.overlay]) {
          if (!v) continue
          expect(v.cx - v.spanX / 2).toBeGreaterThanOrEqual(-0.001)
          expect(v.cx + v.spanX / 2).toBeLessThanOrEqual(1.001)
          expect(v.cy - v.spanY / 2).toBeGreaterThanOrEqual(-0.001)
          expect(v.cy + v.spanY / 2).toBeLessThanOrEqual(1.001)
        }

        // During photograph handovers on desktop, portal width on screen remains tightly aligned
        if (aspect > 1 && f.overlay && f.overlay.alpha > 0.15 && f.overlay.alpha < 0.85) {
          const pBase = PHOTO_LAYERS[f.base.layer].portal.w / f.base.spanX
          const pOver = PHOTO_LAYERS[f.overlay.layer].portal.w / f.overlay.spanX
          expect(Math.abs(pBase - pOver)).toBeLessThan(0.06)
        }
      }
      expect(seenLayers.has('aerial')).toBe(true)
      expect(seenLayers.has('approach')).toBe(true)
      expect(seenLayers.has('entrance')).toBe(true)
    }
  })

  it('reverses smoothly mid-flight and respects reduced-motion preferences', () => {
    const onFlightChange = vi.fn()
    const onApproach = vi.fn()
    const onArrive = vi.fn()

    const director = new CampusDirector('aerial', false, {
      onFlightChange,
      onApproach,
      onArrive,
    })

    director.goTo('entrance')
    expect(director.isFlying).toBe(true)
    expect(director.target).toBe('entrance')

    // Advance ~1.1s (nearly halfway)
    director.update(1.1)
    const midProgress = director.progress
    expect(midProgress).toBeGreaterThan(0.35)
    expect(midProgress).toBeLessThan(0.65)

    // Reverse back to aerial mid-flight — should reverse smoothly from current position
    director.goTo('aerial')
    expect(director.target).toBe('aerial')
    director.update(1.3)
    expect(director.isFlying).toBe(false)
    expect(director.viewpoint).toBe('aerial')
    expect(onArrive).toHaveBeenLastCalledWith('aerial')

    // Reduced motion completes immediately without animation delay
    director.setReducedMotion(true)
    director.goTo('entrance')
    expect(director.isFlying).toBe(false)
    expect(director.viewpoint).toBe('entrance')
    expect(onApproach).toHaveBeenLastCalledWith('entrance')
  })
})
