import { describe, expect, it } from 'vitest'
import { buildRoute, locate, pointAt, type RouteSpec } from '../../src/core/route'

const spec = (seed: number): RouteSpec => ({ type: 'coast', seed, weather: 'clear', obstacles: 'none' })

describe('buildRoute', () => {
  it('gives the same road for the same seed', () => {
    const a = buildRoute(spec(7)), b = buildRoute(spec(7)), c = buildRoute(spec(8))
    expect(a.x).toEqual(b.x)
    expect(a.y).toEqual(b.y)
    expect(a.z).toEqual(b.z)
    expect(a.x).not.toEqual(c.x)
  })

  it('follows the bend, slope and spacing rules on 200 seeds', () => {
    let radius = Infinity, slope = 0, apart = Infinity
    for (let seed = 1; seed <= 200; seed++) {
      const r = buildRoute(spec(seed))
      expect(r.length).toBe(5000)
      for (let i = 1; i < r.n; i++) {
        radius = Math.min(radius, r.ds / Math.max(1e-9, Math.abs(r.heading[i] - r.heading[i - 1])))
        slope = Math.max(slope, Math.abs(r.y[i] - r.y[i - 1]) / r.ds)
      }
      for (let i = 0; i < r.n; i += 5) for (let j = i + 151; j < r.n; j += 5) {
        apart = Math.min(apart, Math.hypot(r.x[i] - r.x[j], r.z[i] - r.z[j]))
      }
    }
    expect(radius).toBeGreaterThanOrEqual(48)
    expect(slope).toBeLessThanOrEqual(0.09)
    expect(apart).toBeGreaterThanOrEqual(60)
  })
})

describe('locate', () => {
  const r = buildRoute(spec(3))

  it('recovers distance and offset, positive on the right', () => {
    for (let k = 1; k <= 50; k++) for (const offset of [-3, 0, 3]) {
      const s = k * 97.3, p = pointAt(r, s, offset)
      const found = locate(r, p.x, p.z, -1)
      expect(Math.abs(found.s - s)).toBeLessThan(0.1)
      expect(Math.abs(found.offset - offset)).toBeLessThan(0.1)
    }
    const centre = pointAt(r, 500, 0), right = pointAt(r, 500, 1)
    expect(right.x - centre.x).toBeCloseTo(-Math.cos(centre.heading), 6)
    expect(right.z - centre.z).toBeCloseTo(Math.sin(centre.heading), 6)
  })

  it('does not jump to a far part of the road', () => {
    expect(locate(r, r.x[900], r.z[900], 100).i).toBeLessThanOrEqual(120)
  })
})
