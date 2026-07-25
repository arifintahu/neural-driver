import { describe, expect, it } from 'vitest'
import { buildTrack, lateral, nearest, TRACK_HALF } from '../../src/nd/track'
import {
  Cone, ConeField, CONE_R_MAX, generateCones, MIN_FREE_GAP, mulberry32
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

describe('generateCones', () => {
  it('always leaves a passable corridor', () => {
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
