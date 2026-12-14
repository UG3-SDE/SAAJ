import { descentMesh, materialWeight, type FlightVertex } from './descent'
import { PHOTO_LAYERS } from './shots'

type P = [number, number]
const images = [PHOTO_LAYERS.aerial.src, '/campus/descent.webp', PHOTO_LAYERS.courtyard.src]
function picture(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = url
  })
}

// Project the photographic texture onto each moving triangle. Slightly
// overlapping clip edges prevent subpixel cracks on high-DPI displays.
function patch(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  src: P[],
  dst: P[],
  opacity: number,
) {
  const [[a, b], [c, d], [e, f]] = src
  const [[x, y], [u, v], [w, h]] = dst
  const det = (c - a) * (f - b) - (e - a) * (d - b)
  if (Math.abs(det) < 0.001 || opacity <= 0) return
  const m = ((u - x) * (f - b) - (w - x) * (d - b)) / det
  const n = ((v - y) * (f - b) - (h - y) * (d - b)) / det
  const p = ((w - x) * (c - a) - (u - x) * (e - a)) / det
  const q = ((h - y) * (c - a) - (v - y) * (e - a)) / det
  ctx.save()
  ctx.beginPath()
  for (let i = 0; i < 3; i++) {
    const [px, py] = dst[i],
      [ax, ay] = dst[(i + 1) % 3],
      [bx, by] = dst[(i + 2) % 3]
    const l = Math.hypot(ax - px, ay - py) || 1,
      r = Math.hypot(px - bx, py - by) || 1
    const nx = (ay - py) / l + (py - by) / r,
      ny = (px - ax) / l + (bx - px) / r
    const pad = (1.1 / Math.max(0.025, nx * nx + ny * ny)) * 2
    ctx.lineTo(px + nx * pad, py + ny * pad)
  }
  ctx.closePath()
  ctx.clip()
  ctx.globalAlpha = opacity
  ctx.setTransform(m, n, p, q, x - m * a - p * b, y - n * a - q * b)
  ctx.drawImage(img, 0, 0)
  ctx.restore()
}

export class DescentSurface {
  private canvas = document.createElement('canvas')
  private ctx = this.canvas.getContext('2d', { alpha: false })
  private photos: HTMLImageElement[] = []
  failed = false
  constructor(private host: HTMLElement) {
    this.canvas.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;display:none;pointer-events:none'
    host.appendChild(this.canvas)
    Promise.all(images.map(picture))
      .then((photos) => {
        this.photos = photos
      })
      .catch(() => {
        this.failed = true
      })
  }
  get ready() {
    return this.photos.length === 3 && !!this.ctx
  }
  hide() {
    this.canvas.style.display = 'none'
  }
  dispose() {
    this.canvas.remove()
  }
  draw(progress: number) {
    const ctx = this.ctx
    if (!ctx || !this.ready) return
    const width = this.host.clientWidth,
      height = this.host.clientHeight
    if (!width || !height) return
    const scale = Math.min(devicePixelRatio, 1600 / Math.max(width, height))
    const w = Math.round(width * scale),
      h = Math.round(height * scale)
    if (this.canvas.width !== w) this.canvas.width = w
    if (this.canvas.height !== h) this.canvas.height = h
    const { k, f, rows } = descentMesh(progress, width / height)
    const triangle = (verts: FlightVertex[], band: number, column: number) => {
      const dst: P[] = verts.map(({ screen: [x, y] }) => [x * w, y * h])
      if (
        dst.every(([x]) => x < 0) ||
        dst.every(([x]) => x > w) ||
        dst.every(([, y]) => y < 0) ||
        dst.every(([, y]) => y > h)
      )
        return
      // The sky becomes visible beyond the far roof edge only on descent.
      const weight =
        k === 1 && band === 0 ? 1 : k === 1 && band === 2 ? 0 : materialWeight(k, f, band, column)
      if (weight < 1)
        patch(
          ctx,
          this.photos[k],
          verts.map((v) => v.a),
          dst,
          1,
        )
      if (weight > 0)
        patch(
          ctx,
          this.photos[k + 1],
          verts.map((v) => v.b),
          dst,
          weight,
        )
    }
    for (let r = 0; r < rows.length - 1; r++)
      for (let i = 0; i < rows[r].length - 1; i++) {
        if (k === 1 && r === 1) continue
        if (k === 1 && r === 2 && (f >= 0.75 || ((i === 0 || i === 7) && f > 0.5))) continue
        const next = k === 1 && r === 0 ? 3 : r + 1
        const a = rows[r][i],
          b = rows[r][i + 1],
          c = rows[next][i],
          d = rows[next][i + 1]
        triangle([a, b, d], r, i)
        triangle([a, d, c], r, i)
      }
    // Brief optical softness during the fastest part of the tilt.
    const speed = Math.sin(Math.PI * progress)
    this.canvas.style.filter = 'blur(' + (1.45 * speed * speed).toFixed(2) + 'px)'
    this.canvas.style.display = 'block'
  }
}
