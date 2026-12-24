import { describe, expect, it } from 'vitest'
import { buildRoute, ROUTE_TYPES, type RouteType } from '../../src/core/route'
import { createGround, SEA_LEVEL } from '../../src/core/terrain'
import { lookOf } from '../../src/view/look'
import { sceneryPlan } from '../../src/view/scenery'
import { tyreWallSpots } from '../../src/view/trackside'

const place = (type: RouteType, seed: number) => {
  const route = buildRoute({ type, seed, weather: 'clear', obstacles: 'none' })
  return { route, ground: createGround(route) }
}
const plan = (type: RouteType, seed: number) => {
  const { route, ground } = place(type, seed)
  return { route, ground, items: sceneryPlan(route, ground, lookOf(type, 'clear')) }
}
const SOFT = ['bush', 'fern']

it('keeps coast plants out of the sea', () => {
  const { items } = plan('coast', 3)
  expect(new Set(items.map(p => p.kind))).toEqual(new Set(['pine', 'bush', 'rock']))
  expect(items.length).toBeGreaterThan(3000)
  for (const p of items) expect(p.y).toBeGreaterThan(SEA_LEVEL)
})

describe.each(ROUTE_TYPES)('%s', type => {
  it('has no solid plant within half + 6.5 m', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const { route, ground, items } = plan(type, seed)
      expect(items.length).toBeGreaterThan(300)
      for (const p of items) {
        const away = Math.abs(ground.near(p.x, p.z)!.offset)
        expect(away).toBeGreaterThanOrEqual(route.half + (SOFT.includes(p.kind) ? 1 : 6.5))
      }
    }
  }, 60000)
})

it('is the same every time', () => {
  expect(plan('snow', 3).items).toEqual(plan('snow', 3).items)
})

it('tyre walls stand outside the reach of the car, on every part of the circuit', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const { route, ground } = place('circuit', seed), spots = tyreWallSpots(route, ground)
    expect(spots.length).toBeGreaterThan(100)
    for (const p of spots) expect(Math.abs(ground.near(p.x, p.z)!.offset)).toBeGreaterThan(route.half + 6.5)
  }
}, 30000)
