import { describe, expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { applyHelp, smoothInput, type RawInput } from '../../src/core/controls'
import { createDrive, stepDrive } from '../../src/core/drive'
import { buildRoute, locate, pointAt } from '../../src/core/route'
import { createCar, type Input } from '../../src/core/vehicle'

const DT = 0.02
const keys = (over: Partial<RawInput> = {}): RawInput =>
  ({ left: false, right: false, up: false, down: false, handbrake: false, ...over })
const rest: Input = { steer: 0, throttle: 0, brake: 0, handbrake: 0 }
const hold = (from: Input, raw: RawInput, steps: number) => {
  let i = from
  for (let k = 0; k < steps; k++) i = smoothInput(i, raw, DT)
  return i
}

describe('smoothInput', () => {
  it('turns the wheel gradually and centres it when released', () => {
    expect(hold(rest, keys({ right: true }), 5).steer).toBeCloseTo(0.25, 5)
    const full = hold(rest, keys({ right: true }), 20)
    expect(full.steer).toBeCloseTo(1, 5)
    expect(hold(full, keys(), 13).steer).toBe(0)
  })

  it('cancels left and right together', () => {
    expect(hold(rest, keys({ left: true, right: true }), 10).steer).toBe(0)
  })

  it('half a trigger gives half the throttle, and half a stick half the steering', () => {
    const half = keys({ stick: { steer: -0.5, throttle: 0.5, brake: 0 } })
    expect(hold(rest, half, 60)).toEqual({ steer: -0.5, throttle: 0.5, brake: 0, handbrake: 0 })
    const full = hold(rest, keys({ stick: { steer: 1, throttle: 1, brake: 0 } }), 60)
    expect(hold(full, half, 60)).toEqual({ steer: -0.5, throttle: 0.5, brake: 0, handbrake: 0 })
  })

  it('a key and a stick together never give more than everything', () => {
    const both = keys({ right: true, up: true, stick: { steer: 0.8, throttle: 0.5, brake: 0 } })
    expect(hold(rest, both, 60)).toMatchObject({ steer: 1, throttle: 1 })
  })
})

it('driving help also works with a stick', () => {
  const drive = createDrive({ type: 'coast', seed: 3, weather: 'clear', obstacles: 'none' }, CROSSOVER, true)
  drive.car.u = 30
  for (let k = 0; k < 40; k++) stepDrive(drive, keys({ stick: { steer: 1, throttle: 1, brake: 0 } }))
  expect(drive.input.steer).toBeGreaterThan(0.9)
  expect(drive.applied.steer).toBeLessThan(0.5)
})

describe('applyHelp', () => {
  const route = buildRoute({ type: 'coast', seed: 3, weather: 'clear', obstacles: 'none' })
  const help = (s: number, u: number, input: Partial<Input>, change: object = {}) => {
    const car = { ...createCar(pointAt(route, s, 0)), u, ...change }
    return applyHelp({ ...rest, ...input }, car, CROSSOVER, route, locate(route, car.x, car.z, -1), CROSSOVER.muTarmac)
  }
  const bendAt = (i: number) => Math.abs(route.heading[i + 1] - route.heading[i])

  it('limits steering at speed but not when slow', () => {
    expect(help(60, 30, { steer: 1 }).steer * CROSSOVER.maxSteer).toBeLessThanOrEqual(0.07)
    expect(help(60, 4, { steer: 1 }).steer).toBe(1)
  })

  it('steers into a slide', () => {
    // The back is sliding out to the left, so the wheel should go left.
    expect(help(60, 15, {}, { v: -5 }).steer).toBeLessThan(-0.1)
  })

  it('brakes before a tight bend, not on a straight', () => {
    let tightest = 0
    for (let i = 100; i < route.n - 60; i++) if (bendAt(i) > bendAt(tightest)) tightest = i
    expect(help(tightest * route.ds - 40, 40, { throttle: 1 }).brake).toBeGreaterThan(0)
    expect(help(20, 25, { throttle: 1 })).toMatchObject({ brake: 0, throttle: 1 })
  })

  it('stays out of a handbrake turn and out of reversing', () => {
    const slide = { steer: 1, handbrake: 1 }
    expect(help(60, 30, slide)).toEqual({ ...rest, ...slide })
    expect(help(60, -2, { steer: 1, brake: 1 }, { reversing: true })).toEqual({ ...rest, steer: 1, brake: 1 })
  })

  it('has not changed on the coast for the crossover', () => {
    for (const [s, steer, brake, throttle] of [
      [100, 0.099997441, 0, 1],
      [500, 0.099997441, 0, 1],
      [900, 0.099997441, 0.282955684, 0.434088631],
      [1300, 0.099997441, 0, 1],
      [1700, 0.099997441, 0.247662539, 0.504674923],
      [2100, 0.099997441, 0, 1],
      [2500, 0.099997441, 0, 1],
      [2900, 0.099997441, 0.5, 0],
      [3300, 0.099997441, 0, 1],
      [3700, 0.099997441, 0.5, 0],
      [4100, 0.099997441, 0.5, 0],
      [4500, 0.099997441, 0, 1]
    ]) {
      const input = help(s, 24, { steer: 0.7, throttle: 1 })
      expect(input.steer).toBeCloseTo(steer, 6)
      expect(input.brake).toBeCloseTo(brake, 6)
      expect(input.throttle).toBeCloseTo(throttle, 6)
    }
  })
})
