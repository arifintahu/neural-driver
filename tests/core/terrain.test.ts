import { describe, expect, it } from 'vitest'
import { buildRoute, locate, pointAt } from '../../src/core/route'
import { createGround, SEA_LEVEL } from '../../src/core/terrain'

const route = buildRoute({ type: 'coast', seed: 3, weather: 'clear', obstacles: 'none' })
const ground = createGround(route)

it('matches the road height on the road', () => {
  for (let k = 1; k <= 50; k++) for (const offset of [-4, 0, 4]) {
    const p = pointAt(route, k * 97.3, offset)
    expect(Math.abs(ground.height(p.x, p.z) - p.y)).toBeLessThan(0.01)
  }
})

it('has no steps across the roadside', () => {
  let steepest = 0
  for (let k = 1; k <= 40; k++) {
    let last = NaN
    for (let offset = -60; offset <= 60; offset += 0.5) {
      const p = pointAt(route, k * 121, offset), h = ground.height(p.x, p.z)
      if (!Number.isNaN(last)) steepest = Math.max(steepest, Math.abs(h - last))
      last = h
    }
  }
  expect(steepest).toBeLessThan(0.6)
})

it('has the sea on the right and hills on the left', () => {
  for (let k = 1; k <= 40; k++) {
    const sea = pointAt(route, k * 121, 150), hill = pointAt(route, k * 121, -150)
    expect(ground.height(sea.x, sea.z)).toBeLessThan(SEA_LEVEL)
    expect(ground.height(hill.x, hill.z)).toBeGreaterThan(5)
  }
})

it('gives the same height with and without a hint', () => {
  for (let k = 0; k < 200; k++) {
    const p = pointAt(route, 20 + k * 24.7, -30 + (k * 7) % 61)
    const hint = locate(route, p.x, p.z, -1).i
    expect(Math.abs(ground.height(p.x, p.z, hint) - ground.height(p.x, p.z))).toBeLessThan(0.01)
  }
})

it('has no walls beyond the ends of the road', () => {
  for (const s of [0, route.length]) {
    const end = pointAt(route, s, 0)
    let steepest = 0
    for (let dx = -700; dx < 700; dx += 5) for (let dz = -700; dz < 700; dz += 5) {
      const x = end.x + dx, z = end.z + dz, h = ground.height(x, z)
      steepest = Math.max(steepest, Math.abs(ground.height(x + 5, z) - h), Math.abs(ground.height(x, z + 5) - h))
    }
    expect(steepest).toBeLessThan(6)
  }
})

describe.each(['forest', 'snow', 'circuit'] as const)('%s', type => {
  const roads = Array.from({ length: 20 }, (_, k) => {
    const route = buildRoute({ type, seed: k + 1, weather: 'clear', obstacles: 'none' })
    return { route, ground: createGround(route) }
  })
  /** Heights across the road every 0.5 m, at 40 places and at the tightest bend. */
  function across(reach: number, use: (offset: number, height: number, last: number) => void) {
    for (const { route, ground } of roads) {
      let tightest = 1
      for (let i = 1; i < route.n - 1; i++) {
        const bend = (k: number) => Math.abs(route.heading[k + 1] - route.heading[k])
        if (bend(i) > bend(tightest)) tightest = i
      }
      for (let k = 0; k <= 40; k++) {
        const s = k === 40 ? tightest * route.ds : route.startS + k * (route.finishS - route.startS) / 40
        let last = NaN
        for (let offset = -reach; offset <= reach; offset += 0.5) {
          const p = pointAt(route, s, offset), h = ground.height(p.x, p.z)
          if (!Number.isNaN(last)) use(offset, h, last)
          last = h
        }
      }
    }
  }

  it('meets the road', () => {
    for (const { route, ground } of roads) for (let s = 30; s < route.finishS; s += 97.3) for (const side of [-1, 0, 1]) {
      const p = pointAt(route, s, side * route.half)
      expect(Math.abs(ground.height(p.x, p.z) - p.y)).toBeLessThan(0.01)
    }
  })

  it('has no steps', () => {
    let steepest = 0
    across(60, (_, h, last) => { steepest = Math.max(steepest, Math.abs(h - last)) })
    expect(steepest).toBeLessThan(0.6)
  })

  it('does not tip over a car that slides off', () => {
    let steepest = 0
    across(roads[0].route.half + 6, (_, h, last) => { steepest = Math.max(steepest, Math.abs(h - last) / 0.5) })
    expect(Math.atan(steepest) * 180 / Math.PI).toBeLessThan(30)
  })

  it('finds the nearest part of the road', () => {
    const { route, ground } = roads[1]
    for (let s = 30; s < Math.min(route.finishS, 1500); s += 31) for (const offset of [-14, 14]) {
      const p = pointAt(route, s, offset), found = ground.near(p.x, p.z)!
      let nearest = Infinity
      for (let i = 0; i < route.n; i++) nearest = Math.min(nearest, Math.hypot(route.x[i] - p.x, route.z[i] - p.z))
      expect(Math.hypot(route.x[found.i] - p.x, route.z[found.i] - p.z)).toBeCloseTo(nearest, 6)
    }
  })
})
