import { expect, it } from 'vitest'
import { buildRoute } from '../../src/core/route'
import { createGround, SEA_LEVEL } from '../../src/core/terrain'
import { sceneryPlan } from '../../src/view/scenery'

const route = buildRoute({ type: 'coast', seed: 3, weather: 'clear', obstacles: 'none' })
const ground = createGround(route)

it('keeps plants and rocks off the road and out of the sea', () => {
  const plan = sceneryPlan(route, ground)
  expect(new Set(plan.map(p => p.kind))).toEqual(new Set(['pine', 'bush', 'rock']))
  expect(plan.length).toBeGreaterThan(3000)
  for (const p of plan) {
    const away = Math.abs(ground.near(p.x, p.z)!.offset)
    // Solid things stay outside the 10 m the car can reach.
    expect(away).toBeGreaterThanOrEqual(p.kind === 'bush' ? 7 : 11)
    expect(p.y).toBeGreaterThan(SEA_LEVEL)
  }
})

it('is the same every time', () => {
  expect(sceneryPlan(route, ground)).toEqual(sceneryPlan(route, ground))
})
