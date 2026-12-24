import { expect, it } from 'vitest'
import { createDrift, type Sliding } from '../../src/core/drift'
import { DT } from '../../src/core/drive'

const RAD = Math.PI / 180
/** A car on a road 8 m wide, moving at `speed` with its nose turned `angle` degrees away from where it goes. */
const car = (angle: number, speed = 15, offset = 0): Sliding => ({
  car: { u: speed * Math.cos(angle * RAD), v: speed * Math.sin(angle * RAD) }, place: { offset }, route: { half: 4 }
} as Sliding)
const drive = (drift: ReturnType<typeof createDrift>, d: Sliding, seconds: number) => {
  for (let k = 0; k < Math.round(seconds / DT); k++) drift.step(d, null)
}

it('a drift counts while it lasts and is added to the score when it ends', () => {
  const drift = createDrift()
  drive(drift, car(30), 2)
  const { now } = drift.read()
  expect(now).toBeGreaterThan(100)
  expect(drift.read().total).toBe(0)
  drive(drift, car(0), 1)
  expect(drift.read()).toEqual({ now: 0, total: now })
})

it('a larger angle and more speed give more points, to the left as to the right', () => {
  const points = (angle: number, speed?: number) => {
    const drift = createDrift()
    drive(drift, car(angle, speed), 2)
    return drift.read().now
  }
  expect(points(40)).toBeGreaterThan(points(20))
  expect(points(30, 25)).toBeGreaterThan(points(30, 15))
  expect(points(-30)).toBe(points(30))
  expect(points(80)).toBe(points(60))
})

it('ordinary driving, a short twitch and sliding slowly give nothing', () => {
  for (const [d, seconds] of [[car(6), 5], [car(30), 0.3], [car(30, 4), 5]] as const) {
    const drift = createDrift()
    drive(drift, d, seconds)
    expect(drift.read().now).toBe(0)
    drive(drift, car(0), 1)
    expect(drift.read().total).toBe(0)
  }
})

it('swinging from one side to the other is still the same drift', () => {
  const drift = createDrift()
  drive(drift, car(30), 1)
  drive(drift, car(0), 0.3)
  drive(drift, car(-30), 1)
  expect(drift.read().total).toBe(0)
  expect(drift.read().now).toBeGreaterThan(150)
})

it('beside the road nothing is added, and after a moment the drift ends', () => {
  const drift = createDrift()
  drive(drift, car(30), 1)
  const { now } = drift.read()
  drive(drift, car(30, 15, 6), 2)
  expect(drift.read()).toEqual({ now: 0, total: now })
  // The kerb still counts as road.
  drive(drift, car(30, 15, 4.8), 1)
  expect(drift.read().now).toBeGreaterThan(0)
})

it('being put back or spinning round loses the drift, but not the score', () => {
  const drift = createDrift()
  drive(drift, car(30), 1)
  drive(drift, car(0), 1)
  const { total } = drift.read()
  for (const kind of ['crash', 'offRoute', 'reset'] as const) {
    drive(drift, car(30), 1)
    drift.step(car(0, 0), { kind, time: 0, s: 0 })
    expect(drift.read()).toEqual({ now: 0, total })
  }
  drive(drift, car(30), 1)
  drive(drift, car(120), 0.1)
  drive(drift, car(0), 1)
  expect(drift.read()).toEqual({ now: 0, total })
})

it('a drift over the finish line counts', () => {
  const drift = createDrift()
  drive(drift, car(30), 1)
  drift.step(car(30), { kind: 'finish', time: 0, s: 0 })
  expect(drift.read().now).toBe(0)
  expect(drift.read().total).toBeGreaterThan(90)
})
