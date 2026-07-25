// Static obstacles: seeded generation with a passability guarantee, plus a spatial
// hash so per-beam raycasting stays cheap with eight cars on the track.

import { CELL, Track } from './track'

export type Cone = { x: number; y: number; r: number }

export const CONE_R_MIN = 26
export const CONE_R_MAX = 46
/** Maximum lateral offset as a fraction of the track half-width. */
export const CONE_MAX_OFFSET = 0.55
/** Minimum free lateral gap that must remain on one side of every cone. */
export const MIN_FREE_GAP = 70
/** Cheap pre-filter and visual-spacing knob only: keeps consecutively *placed* cones from
 *  clustering too tightly along the arc. It does NOT guarantee passability on its own — two
 *  cones on opposite sides of the track can land far enough apart in index yet still jointly
 *  violate MIN_FREE_GAP at some point between them; `enforcePassableCorridor` is what actually
 *  guarantees the combined-corridor invariant, independent of this constant. Raising this back
 *  toward its old value of 25 would not restore passability by itself. */
const MIN_INDEX_SPACING = 10

/** Small fast seeded PRNG, so cone layouts are reproducible. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Places cones near the centerline at `spacing = round(1/density)` index intervals.
 * Every cone satisfies `half + |offset| - r >= MIN_FREE_GAP` as a cheap first filter, and no
 * cone lands within MIN_INDEX_SPACING centerline indices of the previously placed one;
 * candidates that violate either are resampled. That per-cone check is not sufficient on its
 * own — two cones on opposite sides near the same arc position can each pass it while jointly
 * leaving a much narrower corridor — so a validation pass (`enforcePassableCorridor`) follows
 * placement to guarantee the true, combined corridor invariant.
 */
export function generateCones(t: Track, density: number, seed: number): Cone[] {
  return enforcePassableCorridor(t, placeCandidateCones(t, density, seed))
}

/** The per-cone-filtered placement pass, before the combined-corridor validation pass runs.
 *  Exported only so tests can measure how many candidates the validation pass removes. */
export function placeCandidateCones(t: Track, density: number, seed: number): Cone[] {
  const rng = mulberry32(seed)
  const spacing = Math.max(1, Math.round(1 / Math.max(1e-6, density)))
  const cones: Cone[] = []
  let lastIdx = -Infinity
  for (let base = 0; base + spacing <= t.N; base += spacing) {
    let placed: Cone | null = null
    for (let attempt = 0; attempt < 12 && !placed; attempt++) {
      const jitter = Math.round((rng() * 2 - 1) * 6)
      const i = Math.min(t.N - 1, Math.max(0, base + jitter))
      const off = (rng() * 2 - 1) * CONE_MAX_OFFSET * t.half
      const r = CONE_R_MIN + rng() * (CONE_R_MAX - CONE_R_MIN)
      if (i - lastIdx < MIN_INDEX_SPACING) continue
      if (t.half + Math.abs(off) - r < MIN_FREE_GAP) continue
      const p = t.c[i], tg = t.tan[i]
      placed = { x: p.x + tg.nx * off, y: p.y + tg.ny * off, r }
      lastIdx = i
    }
    if (placed) cones.push(placed)
  }
  return cones
}

type BlockedInterval = { lo: number; hi: number; idx: number }

/** Sub-samples evaluated per centerline-station interval when hunting for the narrowest
 *  corridor. Stations sit ~11–13 world units apart, and the merged-chord gap function has
 *  kinks where cone chords enter/leave the merge, so the true minimum over arc length can fall
 *  strictly between two stations. 16 sub-samples per interval (~0.7–0.8 world units apart)
 *  keeps residual interpolation error small enough that MIN_FREE_GAP is enforced with margin —
 *  see the independent 64-sub-sample verification in world.test.ts. */
const SUB_SAMPLES_PER_STATION = 16

/** Safety margin added on top of MIN_FREE_GAP when deciding whether to remove a cone during
 *  enforcement. Sub-sampling at `SUB_SAMPLES_PER_STATION` still leaves a small residual gap
 *  between the enforcement-time estimate and the true continuous minimum (interpolation is not
 *  exact between sub-samples either) — measured up to ~0.2u across the acceptance sweep. Enforcing
 *  against MIN_FREE_GAP + this margin, rather than MIN_FREE_GAP itself, absorbs that residual so
 *  the true minimum still clears MIN_FREE_GAP with comfortable margin instead of by a hair. */
const ENFORCEMENT_MARGIN = 2

/** Interpolated centerline position and (renormalised) tangent/normal frame at fractional
 *  position `frac` in [0, 1) between station `i` and station `i + 1`. */
function interpStation(t: Track, i: number, frac: number) {
  const a = t.c[i], b = t.c[(i + 1) % t.N]
  const ta = t.tan[i], tb = t.tan[(i + 1) % t.N]
  const px = a.x + (b.x - a.x) * frac, py = a.y + (b.y - a.y) * frac
  let tx = ta.x + (tb.x - ta.x) * frac, ty = ta.y + (tb.y - ta.y) * frac
  const len = Math.hypot(tx, ty) || 1
  tx /= len; ty /= len
  return { px, py, tx, ty, nx: -ty, ny: tx }
}

/** Blocked lateral intervals at a point `(px, py)` with frame `(tx, ty, nx, ny)`, and the
 *  widest surviving gap across the full track width. Each cone that reaches this point
 *  (|along| < r) projects onto the lateral axis as a chord `[lat - halfChord, lat + halfChord]`;
 *  merging those intervals and measuring the largest remaining span is the true passability
 *  test — a per-cone check cannot see cones combining across the track width, nor cones
 *  reaching in from a nearby lobe. */
function corridorAtPoint(
  t: Track, cones: Cone[], px: number, py: number, tx: number, ty: number, nx: number, ny: number
): { free: number; blocked: BlockedInterval[] } {
  const blocked: BlockedInterval[] = []
  for (let ci = 0; ci < cones.length; ci++) {
    const c = cones[ci]
    const dx = c.x - px, dy = c.y - py
    const along = dx * tx + dy * ty
    if (Math.abs(along) >= c.r) continue
    const lat = dx * nx + dy * ny
    const halfChord = Math.sqrt(c.r * c.r - along * along)
    blocked.push({ lo: lat - halfChord, hi: lat + halfChord, idx: ci })
  }
  blocked.sort((a, b) => a.lo - b.lo)
  let free = 0, cursor = -t.half
  for (const b of blocked) {
    if (b.lo > cursor) free = Math.max(free, b.lo - cursor)
    cursor = Math.max(cursor, b.hi)
  }
  free = Math.max(free, t.half - cursor)
  return { free, blocked }
}

/**
 * The narrowest true corridor anywhere on the track. At `SUB_SAMPLES_PER_STATION` sub-samples
 * per station interval — including every station itself — the centerline position and tangent
 * are interpolated, every cone that reaches that point is projected onto the lateral axis,
 * overlapping projections are merged, and the widest surviving gap is measured. The minimum of
 * that over the whole track is the real passable-corridor width — this is the specification
 * `generateCones` must satisfy, not the per-cone approximation used to prune candidates during
 * placement, and not a single-station sample, which can miss the true minimum between stations.
 */
export function narrowestCorridor(t: Track, cones: Cone[]): number {
  let worst = Infinity
  for (let i = 0; i < t.N; i++) {
    for (let s = 0; s < SUB_SAMPLES_PER_STATION; s++) {
      const { px, py, tx, ty, nx, ny } = interpStation(t, i, s / SUB_SAMPLES_PER_STATION)
      const free = corridorAtPoint(t, cones, px, py, tx, ty, nx, ny).free
      if (free < worst) worst = free
    }
  }
  return worst
}

/**
 * Guarantees the passable-corridor invariant by removing cones until it holds. While the
 * narrowest true corridor (evaluated at the same sub-station resolution as `narrowestCorridor`)
 * is below MIN_FREE_GAP, finds the point responsible, then — among the cones that block that
 * point — removes whichever one's removal frees up the most space there, and re-checks from
 * scratch. List length strictly decreases each iteration, so this terminates; an empty cone
 * list trivially satisfies the invariant (free space equals the full track width everywhere).
 * Exported only so tests can exercise the removal choice directly with hand-placed cones.
 */
export function enforcePassableCorridor(t: Track, cones: Cone[]): Cone[] {
  let list = cones.slice()
  while (list.length > 0) {
    let worstFree = Infinity, worstI = -1, worstFrac = 0
    for (let i = 0; i < t.N; i++) {
      for (let s = 0; s < SUB_SAMPLES_PER_STATION; s++) {
        const frac = s / SUB_SAMPLES_PER_STATION
        const { px, py, tx, ty, nx, ny } = interpStation(t, i, frac)
        const free = corridorAtPoint(t, list, px, py, tx, ty, nx, ny).free
        if (free < worstFree) { worstFree = free; worstI = i; worstFrac = frac }
      }
    }
    if (worstI < 0 || worstFree >= MIN_FREE_GAP + ENFORCEMENT_MARGIN) break
    const { px, py, tx, ty, nx, ny } = interpStation(t, worstI, worstFrac)
    const { blocked } = corridorAtPoint(t, list, px, py, tx, ty, nx, ny)
    let bestFree = -Infinity, removeIdx = -1
    for (const b of blocked) {
      const without = list.filter((_, idx) => idx !== b.idx)
      const free = corridorAtPoint(t, without, px, py, tx, ty, nx, ny).free
      if (free > bestFree) { bestFree = free; removeIdx = b.idx }
    }
    if (removeIdx < 0) break
    list = list.filter((_, idx) => idx !== removeIdx)
  }
  return list
}

/** Uniform grid over cones. Cell size exceeds the largest cone radius, which the
 *  raycast sampling relies on for correctness. */
export class ConeField {
  private buckets = new Map<number, number[]>()
  private seen: Int32Array
  private stamp = 0

  constructor(public cones: Cone[], private cell = CELL) {
    this.seen = new Int32Array(cones.length)
    for (let i = 0; i < cones.length; i++) {
      const key = this.key(cones[i].x, cones[i].y)
      const b = this.buckets.get(key)
      if (b) b.push(i)
      else this.buckets.set(key, [i])
    }
  }

  private key(x: number, y: number) {
    return (Math.floor(y / this.cell) << 16) ^ (Math.floor(x / this.cell) & 0xffff)
  }

  /** Distance along a unit direction to the first cone surface, or `maxDist` if clear. */
  raycast(ox: number, oy: number, dx: number, dy: number, maxDist: number): number {
    if (!this.cones.length) return maxDist
    let best = maxDist
    this.stamp++
    const step = this.cell / 2
    for (let s = 0; s <= maxDist + step; s += step) {
      const px = ox + dx * Math.min(s, maxDist), py = oy + dy * Math.min(s, maxDist)
      for (let gy = -1; gy <= 1; gy++) for (let gx = -1; gx <= 1; gx++) {
        const b = this.buckets.get(this.key(px + gx * this.cell, py + gy * this.cell))
        if (!b) continue
        for (const i of b) {
          if (this.seen[i] === this.stamp) continue
          this.seen[i] = this.stamp
          const c = this.cones[i]
          const ocx = ox - c.x, ocy = oy - c.y
          const bq = ocx * dx + ocy * dy
          const cq = ocx * ocx + ocy * ocy - c.r * c.r
          const disc = bq * bq - cq
          if (disc < 0) continue
          const sq = Math.sqrt(disc)
          const t1 = -bq - sq, t2 = -bq + sq
          const hit = t1 >= 0 ? t1 : t2 >= 0 ? 0 : -1
          if (hit >= 0 && hit < best) best = hit
        }
      }
    }
    return best
  }

  /** True when a disc of radius `r` at (x, y) overlaps any cone. Single 3×3 lookup, so unlike
   *  `raycast` (which revisits the same neighbourhood from many sample points along a ray and
   *  needs the seen/stamp dedup) each cone lives in exactly one bucket here and can't be visited
   *  twice — no dedup needed. Relies on the same "query radius sum < cell size" assumption as
   *  raycast: car radius 22 + max cone radius 46 = 68 < cell size 80. */
  hits(x: number, y: number, r: number): boolean {
    for (let gy = -1; gy <= 1; gy++) for (let gx = -1; gx <= 1; gx++) {
      const b = this.buckets.get(this.key(x + gx * this.cell, y + gy * this.cell))
      if (!b) continue
      for (const i of b) {
        const c = this.cones[i]
        const rr = c.r + r
        if ((c.x - x) ** 2 + (c.y - y) ** 2 < rr * rr) return true
      }
    }
    return false
  }
}
