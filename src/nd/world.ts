// Static obstacles: seeded generation with a passability guarantee, plus a spatial
// hash so per-beam raycasting stays cheap with eight cars on the track.

import { CELL, lateral, nearest, Track, TRACK_HALF } from './track'

export type Cone = { x: number; y: number; r: number }

export const CONE_R_MIN = 26
export const CONE_R_MAX = 46
/** Maximum lateral offset as a fraction of the track half-width. */
export const CONE_MAX_OFFSET = 0.55
/** Minimum free lateral gap that must remain on one side of every cone. */
export const MIN_FREE_GAP = 70
const MIN_INDEX_SPACING = 10
/** Rationale: Prevents two cones at maximum radius (46 units each) from sitting at the same arc
 *  position on opposite sides of the track and blocking passage. Two such cones stop overlapping
 *  once they are 2 × 46 = 92 world units apart along the centerline. Centerline points sit
 *  roughly 11–13 world units apart, so ~8 indices suffices; 10 carries margin. */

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

/** Blocked lateral intervals at station `i`, and the widest surviving gap across the full
 *  track width. Each cone that reaches this station (|along| < r) projects onto the lateral
 *  axis as a chord `[lat - halfChord, lat + halfChord]`; merging those intervals and measuring
 *  the largest remaining span is the true passability test — a per-cone check cannot see cones
 *  combining across the track width, nor cones reaching in from a nearby lobe. */
function corridorAt(t: Track, cones: Cone[], i: number): { free: number; blocked: BlockedInterval[] } {
  const p = t.c[i], tg = t.tan[i]
  const blocked: BlockedInterval[] = []
  for (let ci = 0; ci < cones.length; ci++) {
    const c = cones[ci]
    const dx = c.x - p.x, dy = c.y - p.y
    const along = dx * tg.x + dy * tg.y
    if (Math.abs(along) >= c.r) continue
    const lat = dx * tg.nx + dy * tg.ny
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
 * The narrowest true corridor anywhere on the track: at every centerline station, every cone
 * that reaches it is projected onto the lateral axis, overlapping projections are merged, and
 * the widest surviving gap is measured. The minimum of that over all stations is the real
 * passable-corridor width — this is the specification `generateCones` must satisfy, not the
 * per-cone approximation used to prune candidates during placement.
 */
export function narrowestCorridor(t: Track, cones: Cone[]): number {
  let worst = Infinity
  for (let i = 0; i < t.N; i++) worst = Math.min(worst, corridorAt(t, cones, i).free)
  return worst
}

/**
 * Guarantees the passable-corridor invariant by removing cones until it holds. While the
 * narrowest true corridor is below MIN_FREE_GAP, finds the station responsible, then — among
 * the cones that block that station — removes whichever one's removal frees up the most space
 * there, and re-checks from scratch. List length strictly decreases each iteration, so this
 * terminates; an empty cone list trivially satisfies the invariant (free space equals the full
 * track width everywhere).
 */
function enforcePassableCorridor(t: Track, cones: Cone[]): Cone[] {
  let list = cones.slice()
  while (list.length > 0) {
    let worstFree = Infinity, worstIdx = -1
    for (let i = 0; i < t.N; i++) {
      const free = corridorAt(t, list, i).free
      if (free < worstFree) { worstFree = free; worstIdx = i }
    }
    if (worstIdx < 0 || worstFree >= MIN_FREE_GAP) break
    const { blocked } = corridorAt(t, list, worstIdx)
    let bestFree = -Infinity, removeIdx = -1
    for (const b of blocked) {
      const without = list.filter((_, idx) => idx !== b.idx)
      const free = corridorAt(t, without, worstIdx).free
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

  /** True when a disc of radius `r` at (x, y) overlaps any cone. */
  hits(x: number, y: number, r: number): boolean {
    this.stamp++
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
