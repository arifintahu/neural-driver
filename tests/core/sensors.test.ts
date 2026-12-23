import { expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { createDrive, stepDrive, type Drive } from '../../src/core/drive'
import type { Obstacle } from '../../src/core/obstacles'
import { locate, pointAt } from '../../src/core/route'
import { driveByScript } from '../../src/core/scriptedDriver'
import { INPUTS, readInputs } from '../../src/core/sensors'

const RANGE = 35, rad = (deg: number) => deg * Math.PI / 180
const make = (seed = 1, obstacles: 'none' | 'some' = 'none') =>
  createDrive({ type: 'coast', seed, weather: 'clear', obstacles }, CROSSOVER, false)

function putAt(d: Drive, s: number, offset: number) {
  const p = pointAt(d.route, s, offset)
  Object.assign(d.car, { x: p.x, z: p.z, h: p.heading })
  d.place = locate(d.route, p.x, p.z, Math.round(s / d.route.ds))
}

/** Adds a cone at a distance and an angle to the left of the car's nose. */
function addCone(d: Drive, distance: number, left: number) {
  const a = d.car.h + left, x = d.car.x + Math.sin(a) * distance, z = d.car.z + Math.cos(a) * distance
  const { s, offset } = locate(d.route, x, z, -1)
  d.obstacles.items.push({ kind: 'cone', x, y: 0, z, r: 0.3, s, offset, heading: 0, group: 0 } satisfies Obstacle)
}

it('measures the road edges', () => {
  const d = make()
  putAt(d, 60, -2)
  const o = readInputs(d)
  expect(o[1]).toBeCloseTo(2 / Math.sin(rad(84.5)) / RANGE, 2)
  expect(o[7]).toBeCloseTo(2 / Math.sin(rad(6.5)) / RANGE, 2)
  expect(o[8]).toBe(1)
  expect(o[14]).toBeCloseTo(6 / Math.sin(rad(84.5)) / RANGE, 2)
})

it('sees a cone ahead but not one behind', () => {
  const d = make()
  putAt(d, 60, -2)
  const before = readInputs(d)
  addCone(d, 20, Math.PI)
  expect(readInputs(d)).toEqual(before)
  addCone(d, 20, rad(-6.5))
  expect(readInputs(d)[8]).toBeCloseTo((20 - 0.3) / RANGE, 2)
})

it('sends nothing seen for radar and close range', () => {
  expect(Array.from(readInputs(make()).slice(18, 30))).toEqual([1, 0, ...Array(10).fill(1)])
})

it('describes the car', () => {
  const d = make()
  d.car.u = 20
  const o = readInputs(d)
  expect(o[30]).toBeCloseTo(0.5, 5)
  expect(o[31]).toBeCloseTo(0.6, 5)
  expect(o[32]).toBeCloseTo(0.95, 5)
  expect(o[33]).toBeCloseTo(0.55, 5)
  expect(o[34]).toBeCloseTo(0.5, 5)
})

it('always sends 35 finite numbers in -1..1', () => {
  const check = (d: Drive) => {
    const o = readInputs(d)
    expect(o).toHaveLength(INPUTS)
    expect(o.every(v => Number.isFinite(v) && Math.abs(v) <= 1)).toBe(true)
  }
  for (let seed = 1; seed <= 3; seed++) {
    const d = make(seed, 'some')
    for (let k = 0; d.status !== 'finished'; k++) {
      if (k % 25 === 0) check(d)
      stepDrive(d, driveByScript(d))
    }
    check(d)
  }
  const off = make()
  putAt(off, 60, 9)
  check(off)
  expect(readInputs(off)[5]).toBe(0)
})

it('knows which way the road bends and which way the car points', () => {
  const d = make(), { heading } = d.route
  const change = (i: number) => heading[i + 25] - heading[i]
  const stations = Array.from({ length: 2400 }, (_, i) => i)
  const right = stations.find(i => change(i) < -0.3)!, left = stations.find(i => change(i) > 0.3)!
  putAt(d, right * 2, -2)
  expect(readInputs(d)[17]).toBeLessThan(-0.2)
  putAt(d, left * 2, -2)
  expect(readInputs(d)[17]).toBeGreaterThan(0.2)
  // Turned to the left of the road, so the road goes to the right.
  d.car.h += 0.4
  expect(readInputs(d)[16]).toBeCloseTo(-0.5, 1)
})
