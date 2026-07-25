// Track geometry: procedural centerlines, borders, and O(1) nearest-point queries.

export type Pt = { x: number; y: number }
export type Tan = { x: number; y: number; nx: number; ny: number }

export type Track = {
  c: Pt[]; inner: Pt[]; outer: Pt[]; tan: Tan[]
  half: number; N: number
  grid: Int16Array; gw: number; gh: number; cell: number
  w: number; h: number
  /** Total centerline length in world units. Used to make progress reward track-independent. */
  lapLength: number
}

export const WORLD_W = 4000
export const WORLD_H = 2560
export const TRACK_HALF = 122
export const CELL = 80
const N_POINTS = 700

export const TRACKS: Record<string, (t: number) => Pt> = {
  'Oval': t => ({ x: Math.cos(t) * 1.45, y: Math.sin(t) }),
  'Winding': t => { const r = 1 + 0.15 * Math.sin(3 * t) + 0.06 * Math.cos(5 * t); return { x: Math.cos(t) * r * 1.35, y: Math.sin(t) * r } },
  'Kidney': t => ({ x: Math.cos(t) * 1.5, y: Math.sin(t) + Math.sin(2 * t) * 0.32 }),
  'Rounded rect': t => { const c = Math.cos(t), s = Math.sin(t); return { x: Math.sign(c) * Math.pow(Math.abs(c), 0.55) * 1.4, y: Math.sign(s) * Math.pow(Math.abs(s), 0.55) } },
  'Hairpins': t => { const r = 1 + 0.2 * Math.sin(2 * t) - 0.08 * Math.cos(4 * t); return { x: Math.cos(t) * r * 1.4, y: Math.sin(t) * r } }
}

export function buildTrack(name: string): Track {
  const fn = TRACKS[name] || TRACKS['Oval']
  const N = N_POINTS, half = TRACK_HALF, w = WORLD_W, h = WORLD_H
  let pts: Pt[] = []
  for (let i = 0; i < N; i++) pts.push(fn((i / N) * Math.PI * 2))
  for (let k = 0; k < 3; k++) {
    pts = pts.map((p, i) => {
      const a = pts[(i - 1 + N) % N], b = pts[(i + 1) % N]
      return { x: (a.x + p.x * 2 + b.x) / 4, y: (a.y + p.y * 2 + b.y) / 4 }
    })
  }
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y)
  }
  const pad = half + 60
  const s = Math.min((w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxY - minY))
  const ox = (w - (maxX - minX) * s) / 2 - minX * s
  const oy = (h - (maxY - minY) * s) / 2 - minY * s
  return buildFromCenterline(pts.map(p => ({ x: p.x * s + ox, y: p.y * s + oy })), half, w, h)
}

/** Derive borders, tangents, lap length and the nearest-index lookup grid from a centerline. */
export function buildFromCenterline(c: Pt[], half: number, w: number, h: number): Track {
  const N = c.length
  const inner: Pt[] = [], outer: Pt[] = [], tan: Tan[] = []
  let lapLength = 0
  for (let i = 0; i < N; i++) {
    const a = c[(i - 1 + N) % N], b = c[(i + 1) % N]
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1
    const nx = -dy / len, ny = dx / len
    tan.push({ x: dx / len, y: dy / len, nx, ny })
    inner.push({ x: c[i].x - nx * half, y: c[i].y - ny * half })
    outer.push({ x: c[i].x + nx * half, y: c[i].y + ny * half })
    const nxt = c[(i + 1) % N]
    lapLength += Math.hypot(nxt.x - c[i].x, nxt.y - c[i].y)
  }
  const cell = CELL, gw = Math.ceil(w / cell) + 1, gh = Math.ceil(h / cell) + 1
  const grid = new Int16Array(gw * gh)
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    const px = gx * cell, py = gy * cell
    let best = 0, bd = 1e18
    for (let i = 0; i < N; i++) {
      const d = (c[i].x - px) ** 2 + (c[i].y - py) ** 2
      if (d < bd) { bd = d; best = i }
    }
    grid[gy * gw + gx] = best
  }
  return { c, inner, outer, tan, half, N, grid, gw, gh, cell, w, h, lapLength }
}

/**
 * Index of the closest centerline point, via a fixed window around the grid's guess.
 *
 * Not exact everywhere. Where a track's lobes pass close together the grid cell can name a
 * point on the wrong lobe, and no local window recovers it: measured against an exhaustive
 * scan over 3500 positions per preset, this is wrong on ~3.7% of positions on Kidney and
 * ~0.2% on Rounded rect, and exact on Oval, Winding and Hairpins. Widening the window does
 * not help (±16 only takes Kidney to ~1.6%) because those positions are genuinely
 * near-equidistant from two sections — a property of the track shape, not an indexing bug.
 *
 * Callers that derive a signal from the returned index — `lateral` for off-track detection,
 * `arcAdvance` for progress reward — inherit that error at those positions. It is bounded
 * and rare, but it is real: treat an isolated implausible reward or lateral reading near a
 * tight lobe as expected rather than as a bug elsewhere.
 */
export function nearest(t: Track, x: number, y: number): number {
  const gx = Math.min(t.gw - 1, Math.max(0, Math.round(x / t.cell)))
  const gy = Math.min(t.gh - 1, Math.max(0, Math.round(y / t.cell)))
  // The window stays pinned to the grid's guess. Recentering it on each improvement — as the
  // original design did, reusing one variable for both — lets the window drift, which made
  // the result wrong on roughly 71% of positions.
  const base = t.grid[gy * t.gw + gx]
  let best = base, bd = 1e18
  for (let k = -6; k <= 6; k++) {
    const i = (base + k + t.N) % t.N
    const d = (t.c[i].x - x) ** 2 + (t.c[i].y - y) ** 2
    if (d < bd) { bd = d; best = i }
  }
  return best
}

/** Signed distance from the centerline; the sign says which side of the racing line. */
export function lateral(t: Track, x: number, y: number): number {
  const i = nearest(t, x, y), p = t.c[i], tg = t.tan[i]
  return (x - p.x) * tg.nx + (y - p.y) * tg.ny
}

/** Forward projection of a displacement onto the centerline tangent at `idx`, in world units. */
export function arcAdvance(t: Track, idx: number, fromX: number, fromY: number, toX: number, toY: number): number {
  const tg = t.tan[idx]
  return (toX - fromX) * tg.x + (toY - fromY) * tg.y
}
