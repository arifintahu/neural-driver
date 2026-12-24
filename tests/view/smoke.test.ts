import * as THREE from 'three'
import { expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { createCar } from '../../src/core/vehicle'
import { createSmoke, smokeAmount } from '../../src/view/smoke'

const car = (part = {}) => ({ ...createCar({ x: 0, y: 0, z: 0, heading: 0 }), u: 15, ...part })

it('smokes when the rear wheels slide or are locked, and not in an ordinary bend', () => {
  expect(smokeAmount(car(), CROSSOVER, 0)).toBe(0)
  expect(smokeAmount(car({ v: -0.5, r: 0.3 }), CROSSOVER, 0)).toBe(0)
  expect(smokeAmount(car({ v: -6, r: 0.5 }), CROSSOVER, 0)).toBeGreaterThan(0.5)
  expect(smokeAmount(car(), CROSSOVER, 1)).toBeGreaterThan(0.3)
  expect(smokeAmount(car({ u: 0 }), CROSSOVER, 1)).toBe(0)
})

it('puffs start at the rear wheels, fade away, and dispose leaves nothing', () => {
  const scene = new THREE.Scene(), smoke = createSmoke(scene, 'clear', false), mesh = scene.children[0] as THREE.Mesh
  const count = () => mesh.visible ? (mesh.geometry as THREE.InstancedBufferGeometry).instanceCount : 0
  expect(count()).toBe(0)
  smoke.update(car(), CROSSOVER, 1, 'tarmac', 0.1)
  expect(count()).toBeGreaterThan(1)
  const at = mesh.geometry.getAttribute('at')
  expect(at.getZ(0)).toBeCloseTo(-CROSSOVER.toRear, 0)
  expect(Math.abs(at.getX(0))).toBeCloseTo(CROSSOVER.width / 2, 0)
  for (let k = 0; k < 30; k++) smoke.update(car(), CROSSOVER, 0, 'tarmac', 0.1)
  expect(count()).toBe(0)
  smoke.update(car(), CROSSOVER, 1, 'dirt', 0.1)
  smoke.clear()
  expect(count()).toBe(0)
  smoke.dispose()
  expect(scene.children).toEqual([])
})

it('never holds more puffs than it has room for', () => {
  const scene = new THREE.Scene(), smoke = createSmoke(scene, 'clear', false)
  for (let k = 0; k < 500; k++) smoke.update(car(), CROSSOVER, 1, 'snow', 0.05)
  const { instanceCount, attributes } = (scene.children[0] as THREE.Mesh).geometry as THREE.InstancedBufferGeometry
  expect(instanceCount).toBeLessThanOrEqual(attributes.at.count)
})
