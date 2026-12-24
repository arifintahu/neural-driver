import { expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { createDrive, DT, stepDrive, type Drive } from '../../src/core/drive'
import { locate, pointAt, type RouteSpec, type RouteType } from '../../src/core/route'
import type { Input } from '../../src/core/vehicle'

const make = (type: RouteType = 'coast', seed = 1, obstacles: RouteSpec['obstacles'] = 'traffic') =>
  createDrive({ type, seed, weather: 'clear', obstacles }, CROSSOVER, false)
const stand: Input = { steer: 0, throttle: 0, brake: 0, handbrake: 1 }
const where = (d: Drive) => d.traffic.map(t => [t.s, t.lane])

function wait(d: Drive, seconds: number) {
  const events = []
  for (let k = 0; k < seconds / DT; k++) { const e = stepDrive(d, stand); if (e) events.push(e.kind) }
  return events
}

it('puts the same slow cars on the same road', () => {
  expect(where(make())).toEqual(where(make()))
  expect(where(make())).not.toEqual(where(make('coast', 2)))
  expect(make().traffic.length).toBeGreaterThan(10)
})

it('uses both lanes, and none near the start', () => {
  const lanes = { left: 0, right: 0 }
  for (let seed = 1; seed <= 20; seed++) {
    const d = make('coast', seed)
    for (const t of d.traffic) {
      lanes[t.lane < 0 ? 'left' : 'right']++
      expect(Math.abs(t.lane)).toBe(d.route.half / 2)
      expect(t.s).toBeGreaterThan(d.place.s + 45)
      expect(t.s).toBeLessThan(d.route.length - 50)
    }
  }
  expect(lanes.left / (lanes.left + lanes.right)).toBeGreaterThan(0.4)
  expect(lanes.left / (lanes.left + lanes.right)).toBeLessThan(0.6)
})

it('drives 14 m/s, and 10 on snow', () => {
  for (const [type, speed] of [['coast', 14], ['circuit', 14], ['snow', 10]] as const) {
    const d = make(type), t = d.traffic[0], from = t.s
    wait(d, 2)
    expect(t.s - from, type).toBeCloseTo(speed * 2, 5)
  }
})

it('stands still until the player starts', () => {
  const d = make(), from = where(d)
  for (let k = 0; k < 50; k++) stepDrive(d, { ...stand, handbrake: 0 })
  expect(where(d)).toEqual(from)
})

it('comes round again on a circuit', () => {
  const d = make('circuit'), lap = d.route.lap!
  const t = d.traffic.find(t => t.lane > 0)!, count = d.traffic.length
  let passed = 0, before = t.s
  for (let k = 0; k < lap / 14 / DT + 10; k++) {
    stepDrive(d, stand)
    if (before < d.place.s && t.s >= d.place.s) passed++
    before = t.s
    expect(Math.abs(t.s - d.place.s)).toBeLessThanOrEqual(lap / 2 + 1)
    // It is on the road, also behind the start line.
    if (Math.abs(t.s - d.place.s) < 50) expect(Math.abs(Math.hypot(t.parts[0].x - t.x, t.parts[0].z - t.z) - 1.4)).toBeLessThan(0.2)
  }
  expect(passed).toBe(1)
  expect(d.traffic).toHaveLength(count)
})

it('queues behind a car that stands still, and drives on when the road is free', () => {
  const d = make('circuit')
  // One lap takes 107 s, so every car in the left lane has arrived by then.
  expect(wait(d, 130)).toEqual([])
  const left = d.traffic.filter(t => t.lane < 0).map(t => t.s).sort((a, b) => b - a)
  const behind = left.filter(s => s < d.place.s)
  expect(d.place.s - behind[0]).toBeGreaterThan(6)
  expect(d.place.s - behind[0]).toBeLessThan(12)
  for (let k = 1; k < behind.length; k++) expect(behind[k - 1] - behind[k]).toBeGreaterThan(6)
  const first = d.traffic.find(t => t.s === behind[0])!
  expect(first.speed).toBeLessThan(0.5)
  for (let k = 0; k < 100; k++) stepDrive(d, { ...stand, handbrake: 0, throttle: 1 })
  expect(first.speed).toBeGreaterThan(3)
})

it('leaves an open road before it ends', () => {
  const d = make('coast'), last = d.traffic.at(-1)!
  wait(d, (d.route.length - 10 - last.s) / 14 + 1)
  expect(d.traffic).not.toContain(last)
  expect(d.traffic.every(t => t.s < d.route.length - 10)).toBe(true)
})

it('is only there when slow cars were chosen', () => {
  for (const obstacles of ['none', 'some', 'lots'] as const) expect(make('coast', 1, obstacles).traffic).toEqual([])
  expect(make().obstacles).toEqual({ items: [], groups: [] })
})

it('waits for a car that stands across the road and reaches into its lane', () => {
  for (const type of ['coast', 'snow', 'circuit'] as const) {
    for (const [offset, turned] of [[0.3, 90], [-0.3, -90], [0.2, 45], [0.1, 20], [0, 160]]) {
      const d = make(type), at = pointAt(d.route, 400, offset)
      Object.assign(d.car, { x: at.x, y: at.y, z: at.z, h: at.heading + turned * Math.PI / 180 })
      d.place = locate(d.route, d.car.x, d.car.z, -1)
      expect(wait(d, 40), `${type}, ${offset} m, ${turned} degrees`).toEqual([])
      expect(d.traffic.some(t => t.s < 400 && t.s > 380 && t.speed < 0.5)).toBe(true)
    }
  }
})
