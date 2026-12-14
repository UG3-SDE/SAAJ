import { staticFrame } from './director'

// Survey points in the three source images, ordered left to right across each
// surface. Matching the same physical edges keeps the doorway fixed as the
// roof disappears behind its parapet. Distances are relative to building width.
type Point = [number, number]
type Row = [number[], number | number[]]
const overhead = [0, 390, 614, 690, 848, 923, 1148, 1586]
const slope = [0, 285, 560, 690, 880, 976, 1274, 1586]
const front = [0, 298, 463, 550, 683, 737, 925, 1200]
const surveys: Row[][] = [
  [
    [overhead, -850],
    [overhead, 0],
    [overhead, [80, 110, 100, 105, 140, 140, 128, 100]],
    [overhead, [440, 425, 397, 397, 397, 397, 448, 448]],
    [overhead, [454, 453, 445, 445, 445, 445, 457, 460]],
    [overhead, 494],
    [[0, 390, 610, 737, 862, 960, 1150, 1586], 673],
    [[0, 390, 610, 737, 862, 960, 1150, 1586], 723],
    [overhead, 992],
  ],
  [
    [slope, -850],
    [slope, -60],
    [slope, [0, 12, 0, 0, 10, 6, 18, 0]],
    [slope, [240, 255, 268, 268, 268, 268, 311, 311]],
    [slope, [305, 300, 324, 324, 324, 324, 330, 330]],
    [slope, 450],
    [[0, 265, 520, 716, 896, 1030, 1300, 1586], 666],
    [[0, 255, 505, 710, 900, 1040, 1310, 1586], 725],
    [slope, 992],
  ],
  [
    [front, 0],
    [front, [363, 374, 333, 363, 370, 374, 378, 292]],
    [front, [375, 394, 366, 374, 374, 375, 401, 321]],
    [front, [407, 405, 376, 376, 376, 376, 439, 390]],
    [front, [421, 420, 421, 421, 421, 421, 444, 410]],
    [front, [563, 544, 552, 552, 552, 552, 541, 557]],
    [[0, 275, 480, 565, 703, 785, 955, 1200], 643],
    [[0, 270, 477, 560, 708, 788, 965, 1200], 676],
    [front, 896],
  ],
]
// The right wing steps down immediately beside the tall stone entrance.
// Give that vertical reveal its own edge instead of stretching the roof diagonally.
for (let k = 0; k < 3; k++) {
  surveys[k] = surveys[k].map(([xs, ys], r) => {
    const x = xs.slice()
    x.splice(6, 0, x[5] + (r >= 5 ? 16 : 3))
    if (typeof ys === 'number') return [x, ys]
    const y = ys.slice()
    y.splice(6, 0, r === 3 ? [447, 310, 438][k] : r === 4 ? [456, 330, 444][k] : y[5])
    return [x, y]
  })
}
const sizes = [
  [1586, 992],
  [1586, 992],
  [1200, 896],
]
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (x: number) => {
  const t = Math.max(0, Math.min(1, x))
  return t * t * (3 - 2 * t)
}
const radians = Math.PI / 180
// Pinhole cameras aimed at the foot of the entrance. The middle pose supplies
// texture for surfaces hidden at either end. No full-frame opacity animation.
const poses = [
  { pitch: 81 * radians, distance: 4.6, focal: 1743, x: 778, y: 494 },
  { pitch: 43 * radians, distance: 3.6, focal: 1780, x: 782, y: 450 },
  { pitch: 11 * radians, distance: 3, focal: 942, x: 615, y: 552 },
]
function pixel(k: number, row: number, col: number): Point {
  const [xs, ys] = surveys[k][row]
  return [xs[col], typeof ys === 'number' ? ys : ys[col]]
}

// Back-project each measured landmark onto its roof, wall or ground depth.
// The source photos have slightly different proportions, so interpolate the
// calibration residuals in world space while the camera travels.
function landmark(k: number, row: number, col: number) {
  const c = poses[k],
    [u, v] = pixel(k, row, col)
  const x = (u - c.x) / c.focal,
    y = (c.y - v) / c.focal
  const s = Math.sin(c.pitch),
    co = Math.cos(c.pitch)
  const height = [0, 0, 0.54, 0.53, 0.4, 0, 0, 0, 0][row]
  const depth =
    row >= 6
      ? (c.distance * s) / (s - y * co)
      : row === 2
        ? c.distance + [0, 0.65, 0.85][k] - height * s
        : c.distance - height * s
  return [
    x * depth,
    (c.distance - depth) * s + y * depth * co,
    (c.distance - depth) * co - y * depth * s,
  ]
}
const world = surveys.map((rows, k) =>
  rows.map((_, r) => surveys[k][0][0].map((_, i) => landmark(k, r, i))),
)
export interface FlightVertex {
  screen: Point
  a: Point
  b: Point
}
export function descentMesh(progress: number, aspect: number) {
  const t = smooth(progress) * 2
  const k = t < 1 ? 0 : 1,
    f = t - k,
    correction = smooth(f)
  const a = poses[k],
    b = poses[k + 1]
  const pitch = mix(a.pitch, b.pitch, f),
    distance = mix(a.distance, b.distance, f)
  const s = Math.sin(pitch),
    co = Math.cos(pitch)
  const midX = Math.min(1, aspect / (1586 / 992)) / (aspect < 0.9 ? 1.015 : 1.14)
  const views = [
    staticFrame('aerial', aspect).base,
    { cx: 0.5, cy: 0.5, spanX: midX, spanY: (midX * 1586) / 992 / aspect },
    staticFrame('courtyard', aspect).base,
  ]
  const framing = views.map((v, i) => ({
    x: 0.5 + (poses[i].x / sizes[i][0] - v.cx) / v.spanX,
    y: 0.5 + (poses[i].y / sizes[i][1] - v.cy) / v.spanY,
    lens: poses[i].focal / (sizes[i][0] * v.spanX),
  }))
  const lens = mix(framing[k].lens, framing[k + 1].lens, f)
  const ox = mix(framing[k].x, framing[k + 1].x, correction)
  const oy = mix(framing[k].y, framing[k + 1].y, correction)
  const rows: FlightVertex[][] = []
  for (let r = 0; r < surveys[0].length; r++) {
    const row: FlightVertex[] = []
    for (let i = 0; i < surveys[0][0][0].length; i++) {
      const [x, y, z] = world[k][r][i].map((v, j) => mix(v, world[k + 1][r][i][j], correction))
      const depth = Math.max(0.4, distance - y * s - z * co)
      let u = ox + (lens * x) / depth
      let v = oy - (lens * aspect * (y * co - z * s)) / depth
      const p = pixel(k, r, i),
        q = pixel(k + 1, r, i)
      const screen = (j: number, axis: number, value: number) => {
        const view = views[j]
        return (
          0.5 +
          (value / sizes[j][axis] - (axis ? view.cy : view.cx)) / (axis ? view.spanY : view.spanX)
        )
      }
      // The distant skyline has no measurable ground depth. It enters from
      // above the roof as the lens levels out. Keep outer edges beyond frame.
      if (r <= 2 || r === 8) v = mix(screen(k, 1, p[1]), screen(k + 1, 1, q[1]), f)
      if (i === 0 || i === 8 || r <= 1) u = mix(screen(k, 0, p[0]), screen(k + 1, 0, q[0]), f)
      if (r) v = Math.max(v, rows[r - 1][i].screen[1] + 0.0001)
      if (i) u = Math.max(u, row[i - 1].screen[0] + 0.0001)

      row.push({ screen: [u, v], a: p, b: q })
    }
    rows.push(row)
  }
  if (k === 1) {
    // The skyline is behind the roof. As the viewing angle falls the roof
    // occludes progressively less of that background, down to zero area.
    for (let i = 0; i < rows[0].length; i++) {
      const rear = rows[2][i],
        edge = rows[3][i]
      const collapse = smooth((f - 0.26) / 0.49)
      rear.screen[1] = mix(rear.screen[1], edge.screen[1], collapse)
      rows[0][i].screen = [edge.screen[0], edge.screen[1] - edge.b[1] / (896 * views[2].spanY)]
    }
  }
  return { k, f, rows }
}

// Exchange detail only on matching surfaces. Keep the roof texture until it
// is foreshortened, and bring in the facade as it becomes visible.
export function materialWeight(k: number, f: number, band: number, column: number) {
  const side = column === 0 || column === 7
  const at =
    k === 0
      ? side
        ? 0.48
        : band < 3
          ? 0.55
          : band < 5
            ? 0.22
            : 0.63
      : side
        ? 0.43
        : band < 5
          ? 0.35
          : 0.57
  const width = 0.085
  return smooth((f - at + width) / (2 * width))
}
