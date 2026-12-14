export type CampusViewpoint = 'aerial' | 'courtyard' | 'east-wing' | 'entrance'

export type AuthPanelMode = 'none' | 'login' | 'register' | 'forgot' | 'update'

/** The real UKH photographs (plus one image-to-image intermediate drone approach). */
export type PhotoLayerId = 'aerial' | 'courtyard' | 'approach' | 'entrance' | 'east'

export interface PhotoGrade {
  /** Multiplicative exposure (1 = unchanged). */
  exposure: number
  /** Warm (+) / cool (-) white-balance shift. */
  warmth: number
  saturation: number
  contrast: number
}

export interface PhotoLayerSpec {
  id: PhotoLayerId
  /** Optimised WebP source. */
  src: string
  /** JPEG fallback source. */
  fallbackSrc: string
  /** Smooth greyscale depth map (0 = sky/far, 1 = foreground). */
  depthSrc: string
  /** Width / height of the photograph. */
  aspect: number
  /**
   * The UKH stone portal is visible in every photograph. It is the shared spatial anchor that
   * keeps the camera continuous when the scene hands over from one photograph to the next.
   * x/y = portal centre (0..1 of image), w = portal width as a fraction of image width.
   */
  portal: { x: number; y: number; w: number }
  /** Depth (0 = far, 1 = near) the lens focuses on — anchored to the UKH building facade. */
  focusDepth: number
  /** Per-photo grade so all scenes read as one shoot under the same afternoon light. */
  grade: PhotoGrade
}

/** A framed composition of one photograph. Coordinates are normalised image space. */
export interface CameraShot {
  layer: PhotoLayerId
  cx: number
  cy: number
  /** 1 = photograph covers the viewport with zero cropping margin. */
  zoom: number
  /** Optical depth-of-field softness 0..1. */
  blur: number
  /** Amount of ambient cinema-drone drift & pointer parallax 0..1. */
  drift: number
  /** Re-framing for portrait (mobile) viewports so the UKH portal & hedges remain centred. */
  portrait?: { cx?: number; cy?: number; zoom?: number }
}

/** Resolved per-frame view of one photograph layer. */
export interface LayerView {
  layer: PhotoLayerId
  cx: number
  cy: number
  /** Visible portion of the image (normalised 0..1), derived from zoom + viewport aspect. */
  spanX: number
  spanY: number
  alpha: number
  blur: number
  /** Depth-aware forward motion (near pixels expand faster than far ones). */
  dolly: number
}

export interface CameraFrame {
  descent?: number
  base: LayerView
  overlay: LayerView | null
  drift: number
  flying: boolean
}
