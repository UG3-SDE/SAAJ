import { useEffect, useRef } from 'react'
import { DescentSurface } from './DescentSurface'
import type { CampusViewpoint } from './types'

// Use the identical flight on browsers without WebGL. Keep the current
// position across direction changes and stop requesting frames at rest.
export function PosterFlight({
  viewpoint,
  reduced,
}: {
  viewpoint: CampusViewpoint
  reduced: boolean
}) {
  const host = useRef<HTMLDivElement>(null)
  const surface = useRef<DescentSurface | null>(null)
  const progress = useRef<number | null>(null)
  useEffect(() => {
    if (!host.current) return
    const scene = new DescentSurface(host.current)
    surface.current = scene
    return () => {
      scene.dispose()
      surface.current = null
    }
  }, [])
  useEffect(() => {
    const scene = surface.current
    if (!scene || !host.current) return
    if (viewpoint !== 'aerial' && viewpoint !== 'courtyard') {
      scene.hide()
      progress.current = null
      return
    }
    const target = viewpoint === 'aerial' ? 0 : 1
    if (progress.current === null || reduced) progress.current = target
    let last = performance.now(),
      id = 0
    function tick(now: number) {
      if (!scene || scene.failed) return
      const dt = Math.min(50, now - last)
      last = now
      if (scene.ready) {
        const p = progress.current ?? target
        progress.current = p + Math.sign(target - p) * Math.min(Math.abs(target - p), dt / 3800)
        scene.draw(progress.current)
      }
      if (!scene.ready || progress.current !== target) id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    const resize =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => scene.draw(progress.current ?? target))
    resize?.observe(host.current)
    return () => {
      cancelAnimationFrame(id)
      resize?.disconnect()
    }
  }, [viewpoint, reduced])
  return <div ref={host} className="absolute inset-0 pointer-events-none" />
}
