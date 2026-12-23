import { expect, it } from 'vitest'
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

it('is tarmac on the road and grass beside it', () => {
  expect([ground.surface(-4), ground.surface(4), ground.surface(4.1), ground.surface(-9)])
    .toEqual(['tarmac', 'tarmac', 'grass', 'grass'])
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
