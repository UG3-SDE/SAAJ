import type { CameraShot, CampusViewpoint, PhotoLayerId, PhotoLayerSpec } from './types'

// The overhead view is an AI interpretation of the courtyard photo. Roof details are approximate.
export const PHOTO_LAYERS: Record<PhotoLayerId, PhotoLayerSpec> = {
  aerial: {
    id: 'aerial',
    src: '/campus/overhead.webp',
    fallbackSrc: '/campus/overhead.jpg',
    depthSrc: '/campus/overhead-depth.webp',
    aspect: 1586 / 992,
    portal: { x: 0.487, y: 0.465, w: 0.195 },
    focusDepth: 0.55,
    grade: { exposure: 1, warmth: 0, saturation: 1, contrast: 1 },
  },
  courtyard: {
    id: 'courtyard',
    src: '/campus/aerial.webp',
    fallbackSrc: '/campus/aerial.jpg',
    depthSrc: '/campus/aerial-depth.webp',
    aspect: 1200 / 896,
    portal: { x: 0.5, y: 0.518, w: 0.23 },
    focusDepth: 0.38,
    grade: { exposure: 1.0, warmth: 0.018, saturation: 1.02, contrast: 1.03 },
  },
  approach: {
    id: 'approach',
    src: '/campus/approach.webp',
    fallbackSrc: '/campus/approach.jpg',
    depthSrc: '/campus/approach-depth.webp',
    aspect: 1376 / 768,
    portal: { x: 0.488, y: 0.47, w: 0.403 },
    focusDepth: 0.34,
    grade: { exposure: 1.05, warmth: -0.028, saturation: 0.96, contrast: 1.0 },
  },
  entrance: {
    id: 'entrance',
    src: '/campus/entrance.webp',
    fallbackSrc: '/campus/entrance.jpg',
    depthSrc: '/campus/entrance-depth.webp',
    aspect: 1264 / 848,
    portal: { x: 0.398, y: 0.36, w: 0.648 },
    focusDepth: 0.3,
    grade: { exposure: 1.0, warmth: 0.014, saturation: 1.0, contrast: 1.03 },
  },
  east: {
    id: 'east',
    src: '/campus/side-angle.webp',
    fallbackSrc: '/campus/side-angle.jpg',
    depthSrc: '/campus/side-angle-depth.webp',
    aspect: 1200 / 896,
    portal: { x: 0.385, y: 0.47, w: 0.196 },
    focusDepth: 0.33,
    grade: { exposure: 1.02, warmth: -0.01, saturation: 0.98, contrast: 1.02 },
  },
}

export const CAMERA_SHOTS: Record<CampusViewpoint, CameraShot> = {
  // 01 Arrival — elevated drone overview overlooking UKH portal & courtyard
  aerial: {
    layer: 'aerial',
    cx: 0.5,
    cy: 0.5,
    zoom: 1.06,
    blur: 0,
    drift: 1,
    portrait: { cx: 0.5, cy: 0.51, zoom: 1.05 },
  },
  // Lower, closer drone hover over the courtyard lawns & hedges
  courtyard: {
    layer: 'courtyard',
    cx: 0.5,
    cy: 0.55,
    zoom: 1.56,
    blur: 0,
    drift: 0.78,
    portrait: { cx: 0.5, cy: 0.54, zoom: 1.46 },
  },
  // Golden-hour side perspective highlighting the 3 stone pilasters & walkway
  'east-wing': {
    layer: 'east',
    cx: 0.5,
    cy: 0.5,
    zoom: 1.06,
    blur: 0,
    drift: 0.82,
    portrait: { cx: 0.54, cy: 0.5, zoom: 1.05 },
  },
  // 04 Authentication — close-range main entrance, softly defocused behind glass auth sheet
  entrance: {
    layer: 'entrance',
    cx: 0.44,
    cy: 0.44,
    zoom: 1.12,
    blur: 0.72,
    drift: 0.32,
    portrait: { cx: 0.41, cy: 0.42, zoom: 1.08 },
  },
}

// Reverse flights reuse the same ordered camera path.
export const LAYER_ORDER: Record<PhotoLayerId, number> = {
  aerial: 0,
  courtyard: 1,
  east: 2,
  approach: 3,
  entrance: 4,
}

export function routeBetween(lo: PhotoLayerId, hi: PhotoLayerId): PhotoLayerId[] {
  if (lo === hi) return [lo]
  if (lo === 'aerial' && hi === 'entrance') return ['aerial', 'approach', 'entrance']
  if (lo === 'courtyard' && hi === 'entrance') return ['courtyard', 'approach', 'entrance']
  return [lo, hi]
}

export const TRANSITION_SECONDS = {
  crossPhoto: 2.35,
  samePhoto: 1.45,
}
