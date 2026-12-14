import { CAMERA_SHOTS, LAYER_ORDER, PHOTO_LAYERS, TRANSITION_SECONDS, routeBetween } from './shots'
import type { CameraFrame, CameraShot, CampusViewpoint, LayerView, PhotoLayerId } from './types'

// ---------------------------------------------------------------------------
// Math helpers
// ---------------------------------------------------------------------------
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}
const easeInOutCubic = (t: number) => {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}
/** Gentle departure, confident cruise, long natural deceleration on arrival. */
const cameraEase = (t: number) => easeInOutCubic(Math.pow(clamp01(t), 0.82))

export function spanX(layer: PhotoLayerId, zoom: number, viewAspect: number) {
  return Math.min(1, viewAspect / PHOTO_LAYERS[layer].aspect) / zoom
}

export function spanY(layer: PhotoLayerId, zoom: number, viewAspect: number) {
  return Math.min(1, PHOTO_LAYERS[layer].aspect / viewAspect) / zoom
}

function clampCenter(c: number, span: number) {
  const a = span / 2
  const b = 1 - span / 2
  return Math.min(Math.max(a, b), Math.max(Math.min(a, b), c))
}

interface ResolvedShot {
  layer: PhotoLayerId
  cx: number
  cy: number
  zoom: number
  blur: number
  drift: number
}

function resolveShot(shot: CameraShot, viewAspect: number): ResolvedShot {
  const portrait = viewAspect < 0.9 && shot.portrait ? shot.portrait : undefined
  const zoom = Math.max(1.01, portrait?.zoom ?? shot.zoom)
  const sx = spanX(shot.layer, zoom, viewAspect)
  const sy = spanY(shot.layer, zoom, viewAspect)
  return {
    layer: shot.layer,
    cx: clampCenter(portrait?.cx ?? shot.cx, sx),
    cy: clampCenter(portrait?.cy ?? shot.cy, sy),
    zoom,
    blur: shot.blur,
    drift: shot.drift,
  }
}

interface VirtualCamera {
  offX: number
  offY: number
  /** Portal width as a fraction of viewport width. */
  f: number
}

function cameraFromShot(s: ResolvedShot, viewAspect: number): VirtualCamera {
  const P = PHOTO_LAYERS[s.layer].portal
  const sx = spanX(s.layer, s.zoom, viewAspect)
  const sy = spanY(s.layer, s.zoom, viewAspect)
  return { offX: (P.x - s.cx) / sx, offY: (P.y - s.cy) / sy, f: P.w / sx }
}

/**
 * Frames a photograph so its UKH stone portal matches the virtual camera, while guaranteeing
 * zoom >= 1.01 so no out-of-bounds edges ever appear on any viewport aspect ratio.
 */
function viewFromCamera(
  layer: PhotoLayerId,
  cam: VirtualCamera,
  viewAspect: number,
  alpha: number,
  blur: number,
  dolly: number,
): LayerView {
  const P = PHOTO_LAYERS[layer].portal
  const rawSx = P.w / cam.f
  const maxSx = Math.min(1, viewAspect / PHOTO_LAYERS[layer].aspect) / 1.01
  const sx = Math.min(rawSx, maxSx)
  const zoom = Math.min(1, viewAspect / PHOTO_LAYERS[layer].aspect) / sx
  const sy = spanY(layer, zoom, viewAspect)
  return {
    layer,
    cx: clampCenter(P.x - cam.offX * sx, sx),
    cy: clampCenter(P.y - cam.offY * sy, sy),
    spanX: sx,
    spanY: sy,
    alpha,
    blur,
    dolly,
  }
}

function viewFromShot(s: ResolvedShot, viewAspect: number): LayerView {
  return {
    layer: s.layer,
    cx: s.cx,
    cy: s.cy,
    spanX: spanX(s.layer, s.zoom, viewAspect),
    spanY: spanY(s.layer, s.zoom, viewAspect),
    alpha: 1,
    blur: s.blur,
    dolly: 0,
  }
}

export function staticFrame(viewpoint: CampusViewpoint, viewAspect: number): CameraFrame {
  const s = resolveShot(CAMERA_SHOTS[viewpoint], viewAspect)
  return { base: viewFromShot(s, viewAspect), overlay: null, drift: s.drift, flying: false }
}

// ---------------------------------------------------------------------------
// Flight path planning & evaluation
// ---------------------------------------------------------------------------
interface FlightPlan {
  from: ResolvedShot
  to: ResolvedShot
  camFrom: VirtualCamera
  camTo: VirtualCamera
  route: PhotoLayerId[]
  push: number
  handovers: number[]
}

const HANDOVER_HALF_WIDTH = 0.15

function cameraAt(plan: FlightPlan, p: number): VirtualCamera {
  const e = cameraEase(p)
  const lnRatio = Math.log(plan.camTo.f / plan.camFrom.f)
  return {
    offX: lerp(plan.camFrom.offX, plan.camTo.offX, e),
    offY: lerp(plan.camFrom.offY, plan.camTo.offY, e),
    f: plan.camFrom.f * Math.exp(lnRatio * e + plan.push * Math.sin(Math.PI * clamp01(p))),
  }
}

function overlayZoomAt(plan: FlightPlan, layer: PhotoLayerId, p: number, viewAspect: number) {
  const cam = cameraAt(plan, p)
  return (Math.min(1, viewAspect / PHOTO_LAYERS[layer].aspect) * cam.f) / PHOTO_LAYERS[layer].portal.w
}

const planCache = new Map<string, FlightPlan>()

function getPlan(lo: CampusViewpoint, hi: CampusViewpoint, viewAspect: number): FlightPlan {
  const key = `${lo}|${hi}|${viewAspect.toFixed(3)}`
  const cached = planCache.get(key)
  if (cached) return cached

  const from = resolveShot(CAMERA_SHOTS[lo], viewAspect)
  const to = resolveShot(CAMERA_SHOTS[hi], viewAspect)
  const camFrom = cameraFromShot(from, viewAspect)
  const camTo = cameraFromShot(to, viewAspect)
  const route = routeBetween(from.layer, to.layer)
  const lnRatio = Math.abs(Math.log(camTo.f / camFrom.f))
  const push = route.length > 1 ? Math.max(0, Math.log(1.65) - lnRatio * 0.6) : 0

  const plan: FlightPlan = { from, to, camFrom, camTo, route, push, handovers: [] }

  const n = route.length - 1
  let minCentre = 0.28
  for (let k = 1; k <= n; k++) {
    const nominal = 0.22 + (0.6 * k) / (n + 0.6)
    // Match the incoming doorway before the blend becomes clearly visible.
    let ready = 0.84
    for (let p = 0; p <= 1; p += 0.01) {
      if (overlayZoomAt(plan, route[k], p - HANDOVER_HALF_WIDTH * 0.45, viewAspect) >= 0.94) {
        ready = p
        break
      }
    }
    const centre = Math.min(0.84, Math.max(nominal, ready, minCentre))
    plan.handovers.push(centre)
    minCentre = centre + 0.22
  }

  if (planCache.size > 64) planCache.clear()
  planCache.set(key, plan)
  return plan
}

export function transitionFrame(
  lo: CampusViewpoint,
  hi: CampusViewpoint,
  p: number,
  viewAspect: number,
): CameraFrame {
  if (lo === 'aerial' && hi === 'courtyard') {
    const progress = clamp01(p)
    const still = staticFrame(progress < 0.5 ? lo : hi, viewAspect)
    return { ...still, overlay: null, descent: progress, flying: true }
  }
  const plan = getPlan(lo, hi, viewAspect)
  const t = clamp01(p)
  const cam = cameraAt(plan, t)

  const eps = 0.01
  const fA = cameraAt(plan, Math.max(0, t - eps)).f
  const fB = cameraAt(plan, Math.min(1, t + eps)).f
  const speed = Math.log(fB / fA) / (Math.min(1, t + eps) - Math.max(0, t - eps))
  const dolly = Math.max(-0.28, Math.min(0.28, speed * 0.11))

  const endBlur =
    plan.from.blur * (1 - smoothstep(0, 0.32, t)) + plan.to.blur * smoothstep(0.68, 1, t)
  const motionSoftness = Math.min(0.32, Math.abs(speed) * 0.12)

  let baseIdx = 0
  let overlayAlpha = 0
  let handoverBump = 0
  for (let k = 0; k < plan.handovers.length; k++) {
    const c = plan.handovers[k]
    const a = smoothstep(c - HANDOVER_HALF_WIDTH, c + HANDOVER_HALF_WIDTH, t)
    if (a >= 1) {
      baseIdx = k + 1
      continue
    }
    if (a > 0) {
      overlayAlpha = a
      handoverBump = Math.sin(Math.PI * a)
    }
    break
  }

  const blur = Math.max(endBlur, motionSoftness + 0.18 * handoverBump)
  const isSingle = plan.route.length === 1

  if (t <= 0) return { ...staticFrame(lo, viewAspect), flying: true }
  if (t >= 1) return { ...staticFrame(hi, viewAspect), flying: true }

  const base = viewFromCamera(plan.route[baseIdx], cam, viewAspect, 1, blur, dolly)
  const overlay =
    !isSingle && overlayAlpha > 0.001 && baseIdx + 1 < plan.route.length
      ? viewFromCamera(plan.route[baseIdx + 1], cam, viewAspect, overlayAlpha, blur, dolly)
      : null

  return {
    base,
    overlay,
    drift: lerp(plan.from.drift, plan.to.drift, cameraEase(t)) * (0.4 + 0.6 * Math.abs(1 - 2 * t)),
    flying: true,
  }
}

// ---------------------------------------------------------------------------
// Director: owns timing, interruption, smooth reversal and arrival callbacks
// ---------------------------------------------------------------------------
export interface DirectorCallbacks {
  onFlightChange?: (flying: boolean) => void
  /** Fired when a move toward `viewpoint` reaches ~72% (camera naturally decelerating). */
  onApproach?: (viewpoint: CampusViewpoint) => void
  onArrive?: (viewpoint: CampusViewpoint) => void
}

interface ActiveTransition {
  lo: CampusViewpoint
  hi: CampusViewpoint
  p: number
  dir: 1 | -1
  duration: number
  approachSent: boolean
}

export class CampusDirector {
  private current: CampusViewpoint
  private active: ActiveTransition | null = null
  private queued: CampusViewpoint | null = null
  private speed = 1
  private reducedMotion: boolean
  private callbacks: DirectorCallbacks
  viewAspect = 16 / 9

  constructor(initial: CampusViewpoint, reducedMotion: boolean, callbacks: DirectorCallbacks = {}) {
    this.current = initial
    this.reducedMotion = reducedMotion
    this.callbacks = callbacks
  }

  get viewpoint(): CampusViewpoint {
    return this.current
  }

  get target(): CampusViewpoint {
    if (!this.active) return this.current
    return this.active.dir > 0 ? this.active.hi : this.active.lo
  }

  get isFlying() {
    return this.active !== null
  }

  get progress() {
    if (!this.active) return 1
    return this.active.dir > 0 ? this.active.p : 1 - this.active.p
  }

  setReducedMotion(value: boolean) {
    this.reducedMotion = value
    if (value && this.active) this.finishNow()
  }

  goTo(next: CampusViewpoint) {
    if (this.reducedMotion) {
      this.queued = null
      const wasFlying = this.active !== null
      this.active = null
      const changed = next !== this.current
      this.current = next
      if (wasFlying) this.callbacks.onFlightChange?.(false)
      if (changed || wasFlying) {
        this.callbacks.onApproach?.(next)
        this.callbacks.onArrive?.(next)
      }
      return
    }

    if (this.active) {
      const target = this.target
      const origin = this.active.dir > 0 ? this.active.lo : this.active.hi
      if (next === target) {
        this.queued = null
        return
      }
      if (next === origin) {
        this.active.dir = this.active.dir > 0 ? -1 : 1
        this.active.approachSent = false
        this.queued = null
        this.speed = 1
        return
      }
      this.queued = next
      this.speed = 3
      return
    }

    if (next === this.current) return
    this.start(this.current, next)
  }

  hurry() {
    if (this.active) this.speed = Math.max(this.speed, 4)
  }

  finishNow() {
    if (!this.active) return
    this.active.p = this.active.dir > 0 ? 1 : 0
    this.update(0)
  }

  private start(from: CampusViewpoint, to: CampusViewpoint) {
    const fromLayer = CAMERA_SHOTS[from].layer
    const toLayer = CAMERA_SHOTS[to].layer
    const samePhoto = fromLayer === toLayer
    const forward = samePhoto || LAYER_ORDER[fromLayer] < LAYER_ORDER[toLayer]
    this.active = {
      lo: forward ? from : to,
      hi: forward ? to : from,
      p: forward ? 0 : 1,
      dir: forward ? 1 : -1,
      duration: [from,to].includes('aerial') && [from,to].includes('courtyard') ? 3.8 : samePhoto ? TRANSITION_SECONDS.samePhoto : TRANSITION_SECONDS.crossPhoto,
      approachSent: false,
    }
    this.speed = 1
    this.callbacks.onFlightChange?.(true)
  }

  update(dt: number) {
    const a = this.active
    if (!a) return
    a.p = clamp01(a.p + (a.dir * dt * this.speed) / a.duration)
    const towardTarget = a.dir > 0 ? a.p : 1 - a.p
    if (!a.approachSent && towardTarget >= 0.72) {
      a.approachSent = true
      this.callbacks.onApproach?.(this.target)
    }
    if (towardTarget >= 1) {
      this.current = this.target
      this.active = null
      this.speed = 1
      this.callbacks.onFlightChange?.(false)
      this.callbacks.onArrive?.(this.current)
      const q = this.queued
      this.queued = null
      if (q && q !== this.current) this.goTo(q)
    }
  }

  frame(): CameraFrame {
    if (!this.active) return staticFrame(this.current, this.viewAspect)
    return transitionFrame(this.active.lo, this.active.hi, this.active.p, this.viewAspect)
  }
}
