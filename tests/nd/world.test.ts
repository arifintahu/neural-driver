import { describe, expect, it } from 'vitest'
import { buildTrack, lateral, nearest, Track, TRACK_HALF } from '../../src/nd/track'
import {
  Cone, ConeField, CONE_R_MAX, enforcePassableCorridor, generateCones, MIN_FREE_GAP, mulberry32,
  narrowestCorridor, placeCandidateCones
} from '../../src/nd/world'

function bruteRaycast(cones: Cone[], ox: number, oy: number, dx: number, dy: number, maxDist: number) {
  let best = maxDist
  for (const c of cones) {
    const ocx = ox - c.x, ocy = oy - c.y
    const b = ocx * dx + ocy * dy
    const cc = ocx * ocx + ocy * ocy - c.r * c.r
    const disc = b * b - cc
    if (disc < 0) continue
    const sq = Math.sqrt(disc)
    const t1 = -b - sq, t2 = -b + sq
    const t = t1 >= 0 ? t1 : t2 >= 0 ? 0 : -1
    if (t >= 0 && t < best) best = t
  }
  return best
}

describe('mulberry32', () => {
  it('is deterministic for a given seed', () => {
    const a = mulberry32(42), b = mulberry32(42)
    for (let i = 0; i < 20; i++) expect(a()).toBe(b())
  })

  it('stays inside [0, 1)', () => {
    const r = mulberry32(7)
    for (let i = 0; i < 1000; i++) {
      const v = r()
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })
})

const PRESETS = ['Oval', 'Winding', 'Kidney', 'Rounded rect', 'Hairpins']
const SEEDS = 20
const DENSITIES = [0.06, 0.12, 0.20]

describe('narrowestCorridor', () => {
  it('returns the full inner-to-outer track width for an empty cone list', () => {
    // The spec algorithm merges blocked intervals across the full lateral span
    // [-half, +half]; with no cones at all, that whole 2*half span is free.
    const t = buildTrack('Oval')
    expect(narrowestCorridor(t, [])).toBe(2 * t.half)
  })

  it('returns something smaller for a cone placed at the centerline', () => {
    const t = buildTrack('Oval')
    const c = { x: t.c[0].x, y: t.c[0].y, r: 30 }
    expect(narrowestCorridor(t, [c])).toBeLessThan(t.half)
  })
})

describe('enforcePassableCorridor', () => {
  it('removes the cone whose removal frees the most space, when two individually-valid cones jointly block a station', () => {
    // Hand-placed fixture, not routed through placeCandidateCones: two cones at the same arc
    // station (index 0) on opposite sides of the centerline. Each passes the per-cone check on
    // its own, but together their chords overlap in the middle and leave less than
    // MIN_FREE_GAP. This isolates the removal *choice* itself, independent of the randomised
    // integration coverage in the tests above.
    const t = buildTrack('Oval')
    const p = t.c[0], tg = t.tan[0]
    const a: Cone = { x: p.x + tg.nx * 10, y: p.y + tg.ny * 10, r: 46 }
    const b: Cone = { x: p.x + tg.nx * -15, y: p.y + tg.ny * -15, r: 40 }
    expect(TRACK_HALF + 10 - a.r).toBeGreaterThanOrEqual(MIN_FREE_GAP) // a passes alone
    expect(TRACK_HALF + 15 - b.r).toBeGreaterThanOrEqual(MIN_FREE_GAP) // b passes alone
    expect(narrowestCorridor(t, [a, b])).toBeLessThan(MIN_FREE_GAP) // but not together

    const result = enforcePassableCorridor(t, [a, b])

    expect(narrowestCorridor(t, result)).toBeGreaterThanOrEqual(MIN_FREE_GAP)
    // Removing `a` frees 97u at this station; removing `b` frees only 66u (still under the
    // floor). The heuristic must pick the removal that actually restores the invariant, not
    // just the larger cone or the first one in the blocked list.
    expect(result).toEqual([b])
  })
})

describe('generateCones', () => {
  it('always leaves a passable corridor (true combined-cone invariant)', () => {
    const narrowestByDensity: Record<number, number> = Object.fromEntries(DENSITIES.map(d => [d, Infinity]))
    for (const preset of PRESETS) {
      const t = buildTrack(preset)
      for (let seed = 0; seed < SEEDS; seed++) {
        for (const density of DENSITIES) {
          const cones = generateCones(t, density, seed)
          const worst = narrowestCorridor(t, cones)
          narrowestByDensity[density] = Math.min(narrowestByDensity[density], worst)
          expect(worst).toBeGreaterThanOrEqual(MIN_FREE_GAP)
        }
      }
    }
    for (const density of DENSITIES) {
      console.log(`density ${density}: narrowest true corridor after fix = ${narrowestByDensity[density].toFixed(2)}u`)
    }
  })

  it('keeps the existing per-cone free-gap check as a sanity floor', () => {
    const t = buildTrack('Winding')
    for (let seed = 0; seed < 25; seed++) {
      for (const cones of [generateCones(t, 0.06, seed), generateCones(t, 0.12, seed)]) {
        for (const c of cones) {
          const off = Math.abs(lateral(t, c.x, c.y))
          expect(TRACK_HALF + off - c.r).toBeGreaterThanOrEqual(MIN_FREE_GAP)
          expect(c.r).toBeLessThanOrEqual(CONE_R_MAX)
        }
      }
    }
  })

  it('reports how many cones the validation pass removes, per density', () => {
    // Compares the per-cone-filtered candidate set (placeCandidateCones) against the final,
    // validated output (generateCones) across every preset x seed combination, so the cost of
    // the combined-corridor guarantee is visible.
    for (const density of DENSITIES) {
      let before = 0, after = 0
      for (const preset of PRESETS) {
        const t = buildTrack(preset)
        for (let seed = 0; seed < SEEDS; seed++) {
          before += placeCandidateCones(t, density, seed).length
          after += generateCones(t, density, seed).length
        }
      }
      const n = PRESETS.length * SEEDS
      console.log(
        `density ${density}: avg candidates ${(before / n).toFixed(2)}, ` +
        `avg after validation ${(after / n).toFixed(2)}, ` +
        `avg removed ${((before - after) / n).toFixed(2)}`
      )
      // The validation pass should only ever need to drop a small fraction of candidates to
      // restore the combined-corridor invariant. A regression that starts removing most of the
      // field (e.g. a bug that keeps re-flagging the same station) would blow well past this.
      expect(before - after).toBeLessThan(before * 0.25)
    }
  })

  it('keeps consecutive cones at least 10 centerline indices apart', () => {
    const t = buildTrack('Hairpins')
    const cones = generateCones(t, 0.06, 3)
    const idx = cones.map(c => nearest(t, c.x, c.y)).sort((a, b) => a - b)
    for (let i = 1; i < idx.length; i++) expect(idx[i] - idx[i - 1]).toBeGreaterThanOrEqual(10)
  })

  it('is deterministic for a given seed and varies across seeds', () => {
    const t = buildTrack('Oval')
    expect(generateCones(t, 0.06, 1)).toEqual(generateCones(t, 0.06, 1))
    expect(generateCones(t, 0.06, 1)).not.toEqual(generateCones(t, 0.06, 2))
  })

  it('places more cones at higher density with meaningful effect across the range', () => {
    const t = buildTrack('Oval')
    const count04 = generateCones(t, 0.04, 5).length
    const count06 = generateCones(t, 0.06, 5).length
    const count12 = generateCones(t, 0.12, 5).length
    // density parameter must have real observable effect: 0.12 should produce
    // significantly more cones than 0.04 (not just one more), and 0.06 in between
    expect(count12).toBeGreaterThan(count06)
    expect(count06).toBeGreaterThan(count04)
    expect(count12 - count04).toBeGreaterThan(10) // meaningful difference across range
  })
})

describe('ConeField.raycast', () => {
  it('returns maxDist when there are no cones', () => {
    expect(new ConeField([]).raycast(0, 0, 1, 0, 500)).toBe(500)
  })

  it('hits a cone dead ahead at the near surface', () => {
    const f = new ConeField([{ x: 200, y: 0, r: 30 }])
    expect(f.raycast(0, 0, 1, 0, 500)).toBeCloseTo(170, 4)
  })

  it('misses a cone off to the side', () => {
    const f = new ConeField([{ x: 200, y: 400, r: 30 }])
    expect(f.raycast(0, 0, 1, 0, 500)).toBe(500)
  })

  it('ignores cones behind the ray origin', () => {
    const f = new ConeField([{ x: -200, y: 0, r: 30 }])
    expect(f.raycast(0, 0, 1, 0, 500)).toBe(500)
  })

  it('returns zero when the origin is inside a cone', () => {
    const f = new ConeField([{ x: 10, y: 0, r: 30 }])
    expect(f.raycast(0, 0, 1, 0, 500)).toBe(0)
  })

  it('returns the nearest of several cones', () => {
    const f = new ConeField([{ x: 400, y: 0, r: 20 }, { x: 150, y: 0, r: 20 }])
    expect(f.raycast(0, 0, 1, 0, 900)).toBeCloseTo(130, 4)
  })

  it('matches brute force over random rays', () => {
    const rng = mulberry32(99)
    const cones: Cone[] = []
    for (let i = 0; i < 60; i++) {
      cones.push({ x: rng() * 4000, y: rng() * 2560, r: 26 + rng() * 20 })
    }
    const f = new ConeField(cones)
    for (let i = 0; i < 3000; i++) {
      const ox = rng() * 4000, oy = rng() * 2560, a = rng() * Math.PI * 2
      const dx = Math.cos(a), dy = Math.sin(a)
      expect(f.raycast(ox, oy, dx, dy, 620)).toBeCloseTo(bruteRaycast(cones, ox, oy, dx, dy, 620), 4)
    }
  })
})

describe('ConeField.hits', () => {
  it('detects overlap and clears a gap', () => {
    const f = new ConeField([{ x: 100, y: 100, r: 30 }])
    expect(f.hits(100, 100, 22)).toBe(true)
    expect(f.hits(145, 100, 22)).toBe(true)
    expect(f.hits(160, 100, 22)).toBe(false)
  })
})
