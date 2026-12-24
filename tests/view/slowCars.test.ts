import * as THREE from 'three'
import { beforeEach, expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { createDrive, DT, stepDrive } from '../../src/core/drive'
import type { Spot } from '../../src/view/shapes'
import { createSlowCars, slowSpots } from '../../src/view/slowCars'

const me = { x: 0, z: 0 }
const spot = (z: number, x = 2): Spot => ({ x, y: 0, z, heading: 0 })
let scene: THREE.Scene, cars: ReturnType<typeof createSlowCars>
beforeEach(() => {
  scene = new THREE.Scene()
  scene.fog = new THREE.Fog(0xffffff, 10, 100)
  cars = createSlowCars(scene, 'clear', () => 0)
})
const shown = () => scene.children.filter(o => o.visible)
const at = (z: number) => shown().find(o => Math.abs(o.position.z - z) < 0.01)

it('shows only the nearest four', () => {
  cars.show([spot(500), spot(100), spot(300), spot(-20), spot(200)], me, 0.02)
  expect(shown().map(o => o.position.z).sort((a, b) => a - b)).toEqual([-20, 100, 200, 300])
  cars.show([], me, 0.02)
  expect(shown()).toEqual([])
})

it('a slow car keeps its model while others come and go', () => {
  cars.show([spot(10), spot(18), spot(300)], me, 0.02)
  const [first, second, third] = [at(10), at(18), at(300)]
  expect(new Set([first, second, third]).size).toBe(3)
  // The first one is gone, two more come, and all have moved on.
  cars.show([spot(150), spot(100), spot(301), spot(19)], me, 0.02)
  expect(at(19)).toBe(second)
  expect(at(301)).toBe(third)
  expect(shown()).toHaveLength(4)
})

it('dispose leaves nothing in the scene', () => {
  cars.show([spot(10)], me, 0.02)
  cars.dispose()
  expect(scene.children).toEqual([])
})

it('stands on the slope of the road', () => {
  cars.dispose()
  createSlowCars(scene, 'clear', (_, z) => z * 0.1).show([spot(50)], me, 0.02)
  expect(shown()[0].position.y).toBeCloseTo(5, 1)
  expect(shown()[0].rotation.x).toBeCloseTo(-Math.atan(0.1), 2)
})

it('the tail lamps can be seen before the body in fog', () => {
  const tails = () => {
    const found: THREE.MeshStandardMaterial[] = []
    shown()[0].traverse(o => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
      if (m?.emissive?.getHex() === 0xff1a0a) found.push(m)
    })
    return found[0]
  }
  cars.show([spot(110)], me, 0.02)
  expect(tails().fog).toBe(true)
  cars.dispose()
  cars = createSlowCars(scene, 'fog', () => 0)
  const opacity = [50, 110, 400].map(z => {
    cars.show([spot(z)], me, 0.02)
    expect(tails().fog).toBe(false)
    return tails().opacity
  })
  expect(opacity[0]).toBe(1)
  expect(opacity[1]).toBeGreaterThan(0.5)
  expect(opacity[2]).toBe(0)
})

it('moves the slow cars smoothly between two steps, and not before the drive starts', () => {
  const d = createDrive({ type: 'coast', seed: 3, weather: 'clear', obstacles: 'traffic' }, CROSSOVER, true)
  expect(slowSpots(d, 0)[0]).toMatchObject({ x: d.traffic[0].x, z: d.traffic[0].z })
  const go = { left: false, right: false, up: true, down: false, handbrake: false }
  for (let k = 0; k < 50; k++) stepDrive(d, go)
  const before = slowSpots(d, 1)[0]
  stepDrive(d, go)
  const after = slowSpots(d, 0)[0], half = slowSpots(d, 0.5)[0]
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(0.01)
  expect(Math.hypot(half.x - before.x, half.z - before.z)).toBeCloseTo(d.traffic[0].speed * DT / 2, 2)
})

it('leaves out slow cars that are far behind', () => {
  const d = createDrive({ type: 'coast', seed: 3, weather: 'clear', obstacles: 'traffic' }, CROSSOVER, true)
  const all = slowSpots(d, 1).length
  d.place = { ...d.place, s: d.traffic[1].s + 20 }
  expect(slowSpots(d, 1)).toHaveLength(all - 1)
})
