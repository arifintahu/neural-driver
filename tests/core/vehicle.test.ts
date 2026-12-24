import { describe, expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import tarmacDrive from './fixtures/tarmac-drive.json'
import { createCar, followGround, stepCar, type CarState, type Input } from '../../src/core/vehicle'

const DT = 0.02
const input = (over: Partial<Input> = {}): Input => ({ steer: 0, throttle: 0, brake: 0, handbrake: 0, ...over })
const tarmac = { mu: CROSSOVER.muTarmac, loose: false, slope: 0 }
const car = (u = 0): CarState => ({ ...createCar({ x: 0, y: 0, z: 0, heading: 0 }), u })

function run(c: CarState, seconds: number, i: Input | ((t: number) => Input), env = tarmac) {
  for (let t = 0; t < seconds; t += DT) stepCar(c, CROSSOVER, typeof i === 'function' ? i(t) : i, env, DT)
  return c
}

describe('straight line', () => {
  it('accelerates, tops out and stops like a real crossover', () => {
    const c = car()
    let t = 0
    while (c.u < 100 / 3.6) { stepCar(c, CROSSOVER, input({ throttle: 1 }), tarmac, DT); t += DT }
    expect(t).toBeGreaterThan(7)
    expect(t).toBeLessThan(8.5)
    const from = c.z
    while (c.u > 0) stepCar(c, CROSSOVER, input({ brake: 1 }), tarmac, DT)
    expect(c.z - from).toBeGreaterThan(38)
    expect(c.z - from).toBeLessThan(47)
    const top = run(car(), 90, input({ throttle: 1 })).u * 3.6
    expect(top).toBeGreaterThan(200)
    expect(top).toBeLessThan(230)
  })

  it('is slower on grass', () => {
    expect(run(car(), 10, input({ throttle: 1 }), { mu: CROSSOVER.muLoose, loose: true, slope: 0 }).u)
      .toBeLessThan(run(car(), 10, input({ throttle: 1 })).u)
  })

  it('stops, then reverses slowly while the brake is held', () => {
    const c = run(car(10), 2, input({ brake: 1 }))
    run(c, 4, input({ brake: 1 }))
    expect(c.reversing).toBe(true)
    expect(c.u).toBeLessThan(-1)
    expect(c.u).toBeGreaterThanOrEqual(-2.78)
    run(c, 3, input({ throttle: 1 }))
    expect(c.reversing).toBe(false)
    expect(c.u).toBeGreaterThan(1)
  })

  it('stays put on a slope without input', () => {
    for (const slope of [0.09, -0.09]) {
      expect(Math.abs(run(car(), 5, input(), { ...tarmac, slope }).z)).toBeLessThan(0.1)
    }
  })
})

describe('cornering', () => {
  it('turns right for positive steer', () => {
    const c = run(car(14), 1, input({ steer: 0.3 }))
    expect(c.h).toBeLessThan(0)
    expect(c.x).toBeLessThan(0)
  })

  it('turns less on a loose surface', () => {
    const dry = run(car(14), 2, input({ steer: 1 }))
    const loose = run(car(14), 2, input({ steer: 1 }), { ...tarmac, mu: CROSSOVER.muLoose })
    expect(loose.r).toBeLessThan(dry.r * 0.7)
  })

  it('cannot corner harder than the tyres allow', () => {
    const c = car(25)
    let most = 0
    run(c, 3, () => { most = Math.max(most, Math.abs(c.u * c.r) / 9.81); return input({ steer: 1, throttle: 0.5 }) })
    // The first turn-in overshoots briefly, so judge the settled value.
    expect(Math.abs(c.u * c.r) / 9.81).toBeLessThan(0.95)
    expect(most).toBeLessThan(1.4)
  })

  it('slides with the handbrake', () => {
    const c = run(car(16), 0.8, input({ steer: 0.6, handbrake: 1 }))
    expect(Math.abs(Math.atan2(c.v, c.u)) * 180 / Math.PI).toBeGreaterThan(15)
  })

  it('stays stable through violent steering on grass', () => {
    const c = car(25)
    let spin = 0
    run(c, 10, t => { spin = Math.max(spin, Math.abs(c.r)); return input({ steer: Math.sin(t * 4) > 0 ? 1 : -1, throttle: 1 }) },
      { mu: CROSSOVER.muLoose, loose: true, slope: 0 })
    for (const v of [c.x, c.z, c.h, c.u, c.v, c.r]) expect(Number.isFinite(v)).toBe(true)
    expect(spin).toBeLessThan(3)
  })
})

it('counts how long the car has been past its tipping point', () => {
  const c = car(10)
  c.roll = 1
  run(c, 0.2, input())
  expect(c.tip).toBeCloseTo(0.2, 1)
  c.roll = 0
  run(c, DT, input())
  expect(c.tip).toBe(0)
})

it('sits on sloping ground', () => {
  const c = car(), slope = Math.tan(0.1)
  followGround(c, CROSSOVER, (_x, z) => 5 + z * slope)
  expect(c.pitch).toBeCloseTo(0.1, 3)
  expect(c.roll).toBeCloseTo(0, 3)
  followGround(c, CROSSOVER, x => 5 + x * slope)   // rises to the left, so the car leans right
  expect(c.roll).toBeCloseTo(0.1, 3)
  expect(c.y).toBeCloseTo(5, 3)
})

it('slides on flat tarmac but never falls over, however hard you steer', () => {
  for (const kmh of [50, 80, 110, 150]) for (const every of [15, 30, 60, 1000]) {
    const car = createCar({ x: 0, y: 0, z: 0, heading: 0 })
    car.u = kmh / 3.6
    for (let k = 0; k < 300; k++) {
      const steer = Math.floor(k / every) % 2 ? -1 : 1
      stepCar(car, CROSSOVER, { steer, throttle: 0.6, brake: 0, handbrake: 0 }, { mu: 0.95, loose: false, slope: 0 }, 0.02)
      expect(car.tip, `${kmh} km/h, turning every ${every} steps`).toBeLessThan(0.1)
    }
  }
})

describe('traction control', () => {
  const snow = { mu: CROSSOVER.muLoose * 0.6, loose: true, slope: 0 }

  it('full power on snow can still steer', () => {
    const turning = (throttle: number) => Math.abs(run(car(10), 1, input({ steer: 0.5, throttle }), snow).r)
    expect(turning(1)).toBeGreaterThan(0.6 * turning(0))
  })

  it('tarmac driving has not changed', () => {
    const c = car()
    for (let k = 0; k < 500; k++) {
      const pull = k % 200 < 150
      stepCar(c, CROSSOVER, { steer: Math.sin(k / 60) * 0.4, throttle: pull ? 1 : 0, brake: pull ? 0 : 0.8, handbrake: k > 450 ? 1 : 0 },
        { mu: 0.95, loose: false, slope: 0.03 }, DT)
    }
    expect(c).toEqual(tarmacDrive)
  })

  it('the handbrake still slides on dirt', () => {
    const dirt = { ...snow, mu: CROSSOVER.muLoose }
    const slide = (handbrake: number) => Math.abs(run(car(14), 0.8, input({ steer: 0.6, handbrake }), dirt).v)
    expect(slide(1)).toBeGreaterThan(2 * slide(0))
  })
})
