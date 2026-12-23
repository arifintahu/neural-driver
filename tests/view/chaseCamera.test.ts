import { expect, it } from 'vitest'
import { createCar } from '../../src/core/vehicle'
import { createChase } from '../../src/view/chaseCamera'
import { interpolateCar } from '../../src/view/carModel'

const flat = () => 0
const car = (over = {}) => ({ ...createCar({ x: 0, y: 0, z: 0, heading: 0 }), ...over })

it('turns the short way round when blending two headings', () => {
  const h = interpolateCar(car({ h: 3.1 }), car({ h: -3.1 }), 0.5).h
  expect(Math.cos(h)).toBeLessThan(-0.99)
})

it('blends position and speed', () => {
  const mid = interpolateCar(car({ x: 2, u: 10 }), car({ x: 4, u: 20 }), 0.25)
  expect([mid.x, mid.u]).toEqual([2.5, 12.5])
})

it('sits behind and above the car', () => {
  const view = createChase().update(car(), flat, 0.02, false)
  expect(view.position.z).toBeCloseTo(-6.2, 1)
  expect(view.position.y).toBeCloseTo(2.3, 1)
  expect(view.target.z).toBeCloseTo(8, 1)
})

it('stays above ground that rises behind the car', () => {
  const view = createChase().update(car(), (_, z) => z < -2 ? 10 : 0, 0.02, false)
  expect(view.position.y).toBeGreaterThanOrEqual(11)
})

it('widens the view with speed, but not with reduced motion', () => {
  const run = (u: number, reduceMotion: boolean) => createChase().update(car({ u }), flat, 0.02, reduceMotion).fov
  expect(run(0, false)).toBeCloseTo(58)
  expect(run(45, false)).toBeCloseTo(68)
  expect([run(0, true), run(45, true)]).toEqual([60, 60])
})

it('follows a turn with a lag, and snaps straight behind after a reset', () => {
  const chase = createChase()
  chase.update(car(), flat, 0.02, false)
  const lagging = chase.update(car({ h: 1 }), flat, 0.02, false)
  expect(Math.atan2(-lagging.position.x, -lagging.position.z)).toBeLessThan(0.2)
  chase.snap()
  const behind = chase.update(car({ h: 1 }), flat, 0.02, false)
  expect(Math.atan2(-behind.position.x, -behind.position.z)).toBeCloseTo(1, 3)
})
