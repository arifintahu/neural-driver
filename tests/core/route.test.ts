import { describe, expect, it } from 'vitest'
import { placeObstacles } from '../../src/core/obstacles'
import { buildRoute, isRouteSpec, locate, pointAt, ROUTE_TYPES, type RouteSpec, type RouteType } from '../../src/core/route'
import coastRoads from './fixtures/coast-roads.json'

const spec = (seed: number, type: RouteType = 'coast'): RouteSpec => ({ type, seed, weather: 'clear', obstacles: 'none' })

it('the coast road has not changed', () => {
  for (const { seed, stations, obstacles } of coastRoads) {
    const r = buildRoute({ ...spec(seed), obstacles: 'some' })
    for (const [i, ...at] of stations) expect([r.x[i], r.y[i], r.z[i], r.heading[i]]).toEqual(at)
    expect(placeObstacles(r).items.map(o => [o.s, o.offset, o.r])).toEqual(obstacles)
  }
})

describe('buildRoute', () => {
  it.each(ROUTE_TYPES)('gives the same %s road for the same seed', type => {
    const a = buildRoute(spec(7, type)), b = buildRoute(spec(7, type)), c = buildRoute(spec(8, type))
    expect([a.x, a.y, a.z, a.ice]).toEqual([b.x, b.y, b.z, b.ice])
    expect(a.x).not.toEqual(c.x)
  })

  it.each([
    ['coast', 5000, 48, 0.09, 60, 300], ['forest', 3500, 21, 0.12, 40, 300], ['snow', 4500, 34, 0.085, 50, 300],
    ['circuit', 4620, 18, 0.04, 35, 120]
  ] as const)('%s follows the bend, slope and spacing rules on 200 seeds', (type, length, tightest, steepest, apart, neighbours) => {
    let radius = Infinity, slope = 0, closest = Infinity
    for (let seed = 1; seed <= 200; seed++) {
      const r = buildRoute(spec(seed, type)), lap = r.lap && r.lap / r.ds, n = lap ?? r.n
      expect(r.length).toBe(length)
      for (let i = 1; i < r.n; i++) {
        radius = Math.min(radius, r.ds / Math.max(1e-9, Math.abs(r.heading[i] - r.heading[i - 1])))
        slope = Math.max(slope, Math.abs(r.y[i] - r.y[i - 1]) / r.ds)
      }
      for (let i = 0; i < n; i += 5) for (let j = i + neighbours / r.ds + 1; j < n; j += 5) {
        if (lap && i + lap - j <= neighbours / r.ds) continue
        closest = Math.min(closest, Math.hypot(r.x[i] - r.x[j], r.z[i] - r.z[j]))
      }
    }
    expect(radius).toBeGreaterThanOrEqual(tightest)
    expect(slope).toBeLessThanOrEqual(steepest)
    expect(closest).toBeGreaterThanOrEqual(apart - 1)
  })

  it('has ice only on snow, and never in or near a bend', () => {
    let patches = 0
    for (let seed = 1; seed <= 200; seed++) {
      const r = buildRoute(spec(seed, 'snow'))
      patches += r.ice.length
      for (const [from, to] of r.ice) {
        expect(to - from).toBeGreaterThanOrEqual(25)
        expect(to - from).toBeLessThanOrEqual(50)
        for (let i = Math.floor((from - 20) / r.ds); i < (to + 30) / r.ds; i++) {
          expect(Math.abs(r.heading[i + 1] - r.heading[i]) / r.ds).toBeLessThan(1 / 150)
        }
      }
    }
    expect(patches / 200).toBeGreaterThan(1)
    for (const type of ['coast', 'circuit', 'forest'] as const) expect(buildRoute(spec(1, type)).ice).toEqual([])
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

it('has no slow cars in the forest', () => {
  expect(ROUTE_TYPES.filter(type => isRouteSpec({ ...spec(1, type), obstacles: 'traffic' }))).toEqual(['coast', 'circuit', 'snow'])
})
