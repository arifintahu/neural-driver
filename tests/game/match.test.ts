import { describe, expect, it } from 'vitest'
import { isClean, totalTime, type Drive } from '../../src/core/drive'
import { driveByScript } from '../../src/core/scriptedDriver'
import { DEFAULT_SENSORS } from '../../src/core/sensors'
import type { Input } from '../../src/core/vehicle'
import type { Choice } from '../../src/game/choice'
import { createMatch, type MatchOptions } from '../../src/game/match'

const road: Choice = { car: 'crossover', route: { type: 'coast', seed: 3, weather: 'clear', obstacles: 'none' }, sensors: DEFAULT_SENSORS }
const none = { left: false, right: false, up: false, down: false, handbrake: false }
const up = { ...none, up: true }
const still = (): Input => ({ steer: 0, throttle: 0, brake: 1, handbrake: 0 })
const make = (over: Partial<MatchOptions> = {}) =>
  createMatch(road, { help: true, mine: driveByScript, rival: null, watch: false, ...over })
const run = (m: ReturnType<typeof make>, steps: number, raw = up) => {
  for (let k = 0; k < steps && !m.over(); k++) m.step(raw)
}
/** The player drives by script, through the same door as the keyboard. */
const finish = (m: ReturnType<typeof make>) => {
  for (let k = 0; k < 20000 && !m.over(); k++) m.step(driveByScript(m.drive))
}

describe('ghost', () => {
  it('waits for the player\'s first input', () => {
    const m = make({ rival: driveByScript })
    run(m, 50, none)
    expect(m.ghost()!.steps).toBe(0)
    run(m, 50)
    expect(m.ghost()!.steps).toBe(50)
    expect(m.gap()).toBeNull()
    run(m, 200)
    expect(typeof m.gap()).toBe('number')
  })

  it('does not touch the player', () => {
    const alone = make(), raced = make({ rival: driveByScript })
    for (const m of [alone, raced]) run(m, 1000)
    expect(raced.drive.car).toEqual(alone.drive.car)
    expect(raced.drive.events).toEqual(alone.drive.events)
  })

  it('has a real time when the player finishes first', () => {
    const slow = (d: Drive) => ({ ...driveByScript(d), ...(d.car.u > 15 ? { throttle: 0 } : {}) })
    const m = make({ rival: slow })
    finish(m)
    expect(m.drive.status).toBe('finished')
    expect(m.ghost()!.status).toBe('finished')
    expect(totalTime(m.ghost()!)).toBeGreaterThan(totalTime(m.drive) + 20)
    expect(m.gap()).toBeLessThan(-20)
  })

  it('gives up after 10 setbacks', () => {
    const m = make({ rival: still })
    finish(m)
    expect(m.ghost()!.status).toBe('driving')
    expect(m.ghost()!.events).toHaveLength(11)
  })
})

describe('swapping', () => {
  it('keeps speed and clock, changes the driver and removes the ghost', () => {
    const m = make({ rival: driveByScript })
    run(m, 300)
    const { time } = m.drive, { u } = m.drive.car
    m.swap()
    expect(m.pilot()).toBe('ai')
    expect(m.ghost()).toBeNull()
    expect(m.gap()).toBeNull()
    expect([m.drive.time, m.drive.car.u]).toEqual([time, u])
    run(m, 200, none)
    expect(m.drive.car.u).toBeGreaterThan(u * 0.8)
  })

  it('the AI gets its own setbacks and time, also when the player used up many', () => {
    const m = make()
    for (let k = 0; k < 11; k++) {
      run(m, 20)
      m.reset()
    }
    m.drive.time = 480
    m.swap()
    expect(m.over()).toBe(false)
    run(m, 20000, none)
    expect(m.drive.status).toBe('finished')

    const failing = make({ mine: still })
    run(failing, 100)
    failing.reset()
    failing.swap()
    run(failing, 20000, none)
    expect(failing.over()).toBe(true)
    expect(failing.drive.events).toHaveLength(12)
  })

  it('does not jerk the steering when the player takes the wheel', () => {
    const m = make({ mine: () => ({ steer: 0.5, throttle: 0.2, brake: 0, handbrake: 0 }), help: false })
    m.swap()
    run(m, 5, none)
    m.swap()
    expect(m.pilot()).toBe('you')
    m.step({ ...none, right: true })
    expect(Math.abs(m.drive.applied.steer - 0.5)).toBeLessThanOrEqual(0.1)
  })

  it('makes a drive that cannot be taught and is not clean', () => {
    const m = make()
    run(m, 100)
    m.swap()
    run(m, 100)
    m.swap()
    finish(m)
    expect(m.taught()).toBe('swapped')
    expect(isClean(m.drive)).toBe(false)
    expect(m.drivenBy()).toBe('both')
  })
})

it('returns the recording of a finished drive, and the same one each time', () => {
  const m = make()
  run(m, 10)
  expect(m.taught()).toBeNull()
  finish(m)
  const taught = m.taught()
  expect(taught).toHaveProperty('recording')
  expect(m.taught()).toBe(taught)
  expect(m.drivenBy()).toBe('you')
})

it('cuts what came before the player asked to be put back', () => {
  const m = make()
  for (let k = 0; k < 3000; k++) m.step(driveByScript(m.drive))
  m.reset()
  finish(m)
  expect(m.taught()).toMatchObject({ cutSeconds: 3, cutFor: ['setback'] })
})

describe('watching', () => {
  it('starts by itself, drives to the finish and is not a drive of the player', () => {
    const m = make({ watch: true })
    expect(m.pilot()).toBe('ai')
    run(m, 20000, none)
    expect(m.drive.status).toBe('finished')
    expect(m.drivenBy()).toBe('ai')
    expect(m.taught()).toBe('swapped')
    expect(m.ghost()).toBeNull()
  })

  it('puts a stuck AI back after 5 seconds, reports it after 3 times in one place, and ends after 10', () => {
    const m = make({ watch: true, mine: d => d.place.s > 100 ? still() : driveByScript(d) })
    let at: number[] = []
    for (let k = 0; k < 60000 && !m.over(); k++) {
      const event = m.step(none)
      if (event) at.push(m.drive.steps)
      expect(m.aiStuck(), `step ${k}`).toBe(at.length >= 3)
    }
    expect(at).toHaveLength(11)
    expect(at[1] - at[0]).toBeGreaterThanOrEqual(250)
    expect(at[1] - at[0]).toBeLessThan(260)
    expect(m.drive.status).toBe('driving')
    expect(m.drive.penalty).toBe(33)
  })

  it('is no longer stuck when the player takes the wheel, and then does not end', () => {
    const m = make({ watch: true, mine: still })
    while (!m.aiStuck()) m.step(none)
    m.swap()
    expect(m.aiStuck()).toBe(false)
    run(m, 3000, none)
    expect(m.over()).toBe(false)
  })
})

describe('drift score', () => {
  const turn = { ...up, up: false, right: true, handbrake: true }
  /** Speeds up on the straight at the start, then pulls the handbrake in a turn. */
  const slide = (m: ReturnType<typeof make>) => {
    for (let k = 0; k < 2000 && m.drive.car.u < 17; k++) m.step(driveByScript(m.drive))
    for (let k = 0; k < 90 && m.drift().now === 0; k++) m.step(turn)
  }

  it('the player scores by sliding, and loses that drift when put back', () => {
    const m = make()
    slide(m)
    expect(m.drift().now).toBeGreaterThan(0)
    m.reset()
    expect(m.drift()).toEqual({ now: 0, total: 0 })
  })

  it('stops when the AI takes the wheel', () => {
    const m = make()
    slide(m)
    m.swap()
    run(m, 100)
    expect(m.drift()).toEqual({ now: 0, total: 0 })
  })

  it('a clean drive without the handbrake scores almost nothing', () => {
    const m = make()
    finish(m)
    expect(m.drift().total).toBeLessThan(50)
  })
})
