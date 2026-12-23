import { describe, expect, it } from 'vitest'
import { MIN_GAP, narrowestGap, placeObstacles, type Obstacle } from '../../src/core/obstacles'
import { buildRoute, pointAt, ROUTE_TYPES, type RouteSpec, type RouteType } from '../../src/core/route'

const road = (seed: number, obstacles: RouteSpec['obstacles'], type: RouteType = 'coast') =>
  buildRoute({ type, seed, weather: 'clear', obstacles })

it('always leaves a gap, and keeps the left lane free', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const r = road(seed, 'lots'), { items } = placeObstacles(r)
    expect(items.length).toBeGreaterThan(0)
    expect(narrowestGap(r, items)).toBeGreaterThanOrEqual(MIN_GAP)
    for (const o of items) expect(o.offset - o.r).toBeGreaterThanOrEqual(0)
  }
}, 30000)

it('notices a blocked road', () => {
  const r = road(3, 'none')
  const wall: Obstacle[] = [-3, -1, 1, 3].map(offset => {
    const p = pointAt(r, 1000, offset)
    return { kind: 'barrier', x: p.x, y: p.y, z: p.z, r: 0.6, s: 1000, offset, heading: p.heading, group: 0 }
  })
  expect(narrowestGap(r, wall)).toBeLessThan(MIN_GAP)
})

it('spaces groups by the setting, clear of the start and finish', () => {
  expect(placeObstacles(road(1, 'none'))).toEqual({ items: [], groups: [] })
  for (const [setting, metres] of [['some', 250], ['lots', 100]] as const) {
    let total = 0, count = 0
    for (let seed = 1; seed <= 50; seed++) {
      const r = road(seed, setting), { items, groups } = placeObstacles(r)
      for (let g = 1; g < groups.length; g++) { total += groups[g].fromS - groups[g - 1].fromS; count++ }
      for (const o of items) {
        expect(o.s).toBeGreaterThanOrEqual(200)
        expect(o.s).toBeLessThanOrEqual(r.finishS - 200)
      }
    }
    expect(Math.abs(total / count / metres - 1)).toBeLessThan(0.2)
  }
})

it('places cones and roadworks, the same for the same seed', () => {
  const a = placeObstacles(road(5, 'lots')), b = placeObstacles(road(5, 'lots'))
  expect(a).toEqual(b)
  expect(new Set(a.groups.map(g => g.kind))).toEqual(new Set(['cones', 'roadworks']))
})

describe.each(ROUTE_TYPES)('%s', type => {
  it.each(['some', 'lots'] as const)('200 roads keep a gap of 2.8 m on the left, with %s obstacles', setting => {
    for (let seed = 1; seed <= 200; seed++) {
      const r = road(seed, setting, type), { items } = placeObstacles(r)
      expect(items.length).toBeGreaterThan(0)
      expect(narrowestGap(r, items)).toBeGreaterThanOrEqual(MIN_GAP)
      for (const o of items) {
        expect(o.offset - o.r).toBeGreaterThanOrEqual(-r.half + MIN_GAP + 0.1 - 1e-9)
        expect(o.offset).toBeLessThanOrEqual(r.half)
      }
    }
  }, 60000)

  it('only has its own kinds', () => {
    const own = { coast: ['cones', 'roadworks'], circuit: ['cones'], forest: ['log', 'rocks'], snow: ['drift', 'rocks'] }
    const kinds = new Set<string>()
    for (let seed = 1; seed <= 20; seed++) for (const g of placeObstacles(road(seed, 'lots', type)).groups) kinds.add(g.kind)
    expect([...kinds].sort()).toEqual(own[type])
  })
})

it('the circuit has the same cones on every lap', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const r = road(seed, 'lots', 'circuit'), { items, groups } = placeObstacles(r), n = items.length / 3
    expect(groups.length % 3).toBe(0)
    for (let i = 0; i < n; i++) for (const lap of [1, 2]) {
      const first = items[i], later = items[i + lap * n]
      expect([later.offset, later.r]).toEqual([first.offset, first.r])
      expect(later.s).toBeCloseTo(first.s + lap * 1500, 6)
      expect(Math.hypot(later.x - first.x, later.z - first.z)).toBeLessThan(1e-6)
      expect(first.s).toBeGreaterThanOrEqual(r.startS + 100)
    }
  }
})
