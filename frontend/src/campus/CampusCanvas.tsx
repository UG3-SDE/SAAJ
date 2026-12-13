import { PosterFlight } from './PosterFlight'
import { useEffect, useRef, useState } from 'react'
import { useCampus } from './CampusContext'
import { PhotoDepthRenderer } from './PhotoDepthRenderer'
import { CAMERA_SHOTS, PHOTO_LAYERS } from './shots'

function canUseWebGL(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  try {
    const c = document.createElement('canvas')
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

/**
 * Unified Photorealistic UKH Campus Stage.
 * - Uses the real UKH campus photographs as the single source of truth.
 * - Renders depth-aware parallax, portal-locked camera travel, and optical bokeh in WebGL.
 * - Gracefully degrades to GPU-composited `<picture>` photography if WebGL is unavailable,
 *   preserving the exact same unified visual identity without any artificial 3D geometry.
 */
export default function CampusCanvas() {
  const campus = useCampus()
  const glContainerRef = useRef<HTMLDivElement | null>(null)
  const rendererRef = useRef<PhotoDepthRenderer | null>(null)

  const [webglActive, setWebglActive] = useState<boolean>(() => canUseWebGL())
  const [glPainted, setGlPainted] = useState(false)
  const [entered, setEntered] = useState(false)

  const viewpoint = campus?.viewpoint ?? 'aerial'
  const authMode = campus?.authMode ?? 'none'
  const isAuthRoute = campus?.isAuthRoute ?? false
  const isAboutRoute = campus?.isAboutRoute ?? false
  const reducedMotion = campus?.reducedMotion ?? false

  // Subtle arrival fade-in on initial page load
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setEntered(true))
    return () => window.cancelAnimationFrame(id)
  }, [])

  // Mount persistent WebGL Photographic Depth Renderer once
  useEffect(() => {
    if (!webglActive || !glContainerRef.current) return
    const container = glContainerRef.current
    let renderer: PhotoDepthRenderer | null = null

    try {
      renderer = new PhotoDepthRenderer({
        container,
        initialViewpoint: viewpoint,
        initialAuthMode: authMode,
        reducedMotion,
        onFlightChange: (flying) => campus?.setIsFlying(flying),
        onApproach: (target) => campus?.notifyApproach(target),
        onFirstPaint: () => setGlPainted(true),
        onUnavailable: () => {
          setWebglActive(false)
          setGlPainted(false)
          campus?.notifyApproach('entrance')
        },
      })
      rendererRef.current = renderer
      campus?.registerHurryHandler(() => renderer?.hurry())
    } catch {
      setWebglActive(false)
      setGlPainted(false)
      campus?.notifyApproach('entrance')
    }

    return () => {
      campus?.registerHurryHandler(null)
      renderer?.dispose()
      rendererRef.current = null
      setGlPainted(false)
    }
    // Mount once for the lifetime of the public campus experience so transitions never reset
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webglActive])

  // Drive camera flight when target viewpoint changes
  useEffect(() => {
    if (rendererRef.current) {
      rendererRef.current.goTo(viewpoint)
    } else if (viewpoint === 'entrance') {
      // Non-WebGL fallback: smooth CSS transition settles promptly
      const t = window.setTimeout(() => campus?.notifyApproach('entrance'), reducedMotion ? 0 : 650)
      return () => window.clearTimeout(t)
    }
  }, [viewpoint, reducedMotion, campus])

  // Subtle micro-framing shift between Login & Sign Up
  useEffect(() => {
    rendererRef.current?.setAuthMode(authMode)
  }, [authMode])

  // Sync accessibility motion preference
  useEffect(() => {
    rendererRef.current?.setReducedMotion(reducedMotion)
  }, [reducedMotion])

  const fallbackLayer = CAMERA_SHOTS[viewpoint].layer

  return (
    <div
      data-campus-stage={isAuthRoute || isAboutRoute ? undefined : "landing"}
      onClick={() => {
        if (campus?.isFlying && isAuthRoute) campus.hurryToAuth()
      }}
      className={`fixed inset-0 z-0 overflow-hidden bg-[#0c1522] select-none transition-opacity duration-700 ease-out ${
        entered ? 'opacity-100' : 'opacity-0'
      }`}
      aria-hidden="true"
    >
      {/* Photographic Poster / Non-WebGL Fallback (uses the exact same real UKH photographs) */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${
          webglActive && glPainted ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {(['aerial', 'courtyard', 'entrance', 'east'] as const).map((id) => {
          const spec = PHOTO_LAYERS[id]
          const isVisible = fallbackLayer === id
          const scale =
            id === 'courtyard' && isVisible
              ? 'scale-[1.28] translate-y-[-6%]'
              : isVisible
                ? 'scale-[1.04]'
                : 'scale-100'
          const softBlur =
            id === 'entrance' && isAuthRoute ? 'blur-[6px] brightness-[0.94]' : 'blur-0'

          return (
            <picture
              key={id}
              className={`absolute inset-0 block transition-all duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isVisible ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <source srcSet={spec.src} type="image/webp" />
              <img
                src={spec.fallbackSrc}
                alt=""
                decoding="async"
                className={`h-full w-full object-cover object-center will-change-transform transition-all duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)] ${scale} ${softBlur}`}
              />
            </picture>
          )
        })}
        {!webglActive && <PosterFlight viewpoint={viewpoint} reduced={reducedMotion} />}
      </div>

      {/* Hardware-Accelerated WebGL Depth-Parallax & Optical Bokeh Layer */}
      <div
        ref={glContainerRef}
        className={`absolute inset-0 transition-opacity duration-500 ${
          webglActive && glPainted ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Refined Natural Atmospheric Contrast Gradients (keeps sky & architecture luminous, never muddy) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(10,18,30,0.24) 0%, rgba(10,18,30,0.0) 22%, rgba(10,18,30,0.02) 66%, rgba(8,14,24,0.46) 100%)',
        }}
      />

      {/* Subtle Optical Depth-of-Field Veil during Auth / About over the steady overhead view */}
      <div
        className={`pointer-events-none absolute inset-0 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isAuthRoute
            ? 'bg-[#071328]/36 backdrop-blur-[7px] opacity-100'
            : isAboutRoute
              ? 'bg-[#071328]/42 backdrop-blur-[8px] opacity-100'
              : 'bg-[#071328]/0 backdrop-blur-0 opacity-0'
        }`}
      />
    </div>
  )
}
