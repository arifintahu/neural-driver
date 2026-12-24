import { PerspectiveCamera, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { createCar } from '../../src/core/vehicle'
import { cockpitView, createChase, sensorsView } from '../../src/view/chaseCamera'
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

it('looks down on the car, with 70 m of road ahead of it in the picture', () => {
  for (const [aspect, h] of [[1440 / 900, 0], [1024 / 700, 2]]) {
    const view = sensorsView(car({ x: 5, y: 2, z: 9, h }), aspect), camera = new PerspectiveCamera(view.fov, aspect, 0.1, 1000)
    camera.up.copy(view.up)
    camera.position.copy(view.position)
    camera.lookAt(view.target)
    camera.updateMatrixWorld()
    const me = new Vector3(5, 2, 9).project(camera)
    const far = new Vector3(5 + Math.sin(h) * 70, 2, 9 + Math.cos(h) * 70).project(camera)
    expect(me.x).toBeGreaterThan(0.1)
    expect(me.y).toBeGreaterThan(-0.9)
    expect(far.x).toBeCloseTo(me.x, 3)
    expect(far.y).toBeGreaterThan(me.y)
    expect(far.y).toBeLessThan(0.85)
  }
})

it('sits in the cockpit on the right, and looks where the car points', () => {
  const ahead = cockpitView(car({ x: 10, y: 1, z: 5 }), [0.2, 1.3, 0.4])
  // Heading 0 points along z, and right is -x.
  expect(ahead.position.toArray()).toEqual([expect.closeTo(9.6), expect.closeTo(2.3), expect.closeTo(5.2)])
  expect(ahead.target.x).toBeCloseTo(9.6)
  expect(ahead.target.z).toBeGreaterThan(10)
  const turned = cockpitView(car({ h: Math.PI / 2 }), [0.2, 1.3, 0.4])
  expect(turned.position.toArray()).toEqual([expect.closeTo(0.2), expect.closeTo(1.3), expect.closeTo(0.4)])
  expect(turned.target.x).toBeGreaterThan(5)
})

it('tips with the car in the cockpit', () => {
  const uphill = cockpitView(car({ pitch: 0.2 }), [0, 1.3, 0]), level = cockpitView(car(), [0, 1.3, 0])
  expect(uphill.target.y - uphill.position.y).toBeGreaterThan(level.target.y - level.position.y + 1)
  expect(cockpitView(car({ roll: 0.2 }), [0, 1.3, 0]).up.x).not.toBeCloseTo(0)
})
