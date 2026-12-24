import { expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { examine, isBetter, runExam, runFull, type Exam } from '../../src/core/exam'
import { rng } from '../../src/core/math'
import { createNets, weightsOf } from '../../src/core/pilot'
import type { Setup } from '../../src/core/practice'
import { driveByScript } from '../../src/core/scriptedDriver'
import { smoothInput } from '../../src/core/controls'
import { DT, type Drive } from '../../src/core/drive'
import { createKeyboardPlayer } from '../../src/core/keyboardPlayer'
import { DEFAULT_SENSORS } from '../../src/core/sensors'

const setup: Setup = { type: 'coast', weather: 'clear', obstacles: 'some', car: 'crossover', sensors: DEFAULT_SENSORS }

it('an untrained AI scores below 20%', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const exam = runExam(weightsOf(createNets(rng(seed))), setup)
    expect(exam.score, `seed ${seed}`).toBeLessThan(0.2)
    expect(exam.full).toBeNull()
  }
}, 30000)

it('a scripted driver scores 100% and finishes the full road', () => {
  const exam = examine(driveByScript, setup)
  expect(exam.score).toBe(1)
  expect(exam.finished).toBe(5)
  expect(exam.obstaclesPassed).toBeGreaterThan(5)
  expect(exam.full).toMatchObject({ finished: true, setbacks: 0 })
  expect(exam.full!.time).toBeGreaterThan(150)
}, 30000)

it('there is no full run before all five roads are finished', () => {
  // Drives well, but stops for good on one test road.
  const exam = examine(d => d.route.spec.seed === 903 && d.place.s > 500
    ? { steer: 0, throttle: 0, brake: 1, handbrake: 0 } : driveByScript(d), setup)
  expect(exam.finished).toBe(4)
  expect(exam.score).toBeGreaterThan(0.88)
  expect(exam.score).toBeLessThan(0.92)
  expect(exam.full).toBeNull()
}, 30000)

it('a crash ends a test road where it happened', () => {
  // Steers into the grass and beyond after 300 m.
  const exam = examine(d => ({ ...driveByScript(d), ...(d.place.s > 300 ? { steer: 1 } : {}) }), setup)
  expect(exam.score).toBeGreaterThan(0.27)
  expect(exam.score).toBeLessThan(0.35)
}, 30000)

it('the full run goes on after a setback, and gives up after 10', () => {
  const route = { type: 'coast', seed: 906, weather: 'clear', obstacles: 'none' } as const
  let turned = 0
  const crashAt = (limit: number) => (d: Drive) => {
    const crash = d.place.s > 600 && d.events.length < limit
    if (crash) turned++
    return crash ? { steer: 1, throttle: 1, brake: 0, handbrake: 0 } : driveByScript(d)
  }
  const once = runFull(crashAt(2), route, CROSSOVER)
  expect(once).toMatchObject({ finished: true, setbacks: 2 })
  expect(runFull(crashAt(Infinity), route, CROSSOVER)).toMatchObject({ finished: false, setbacks: 11 })
  expect(turned).toBeGreaterThan(0)
  const still = runFull(d => d.place.s > 600 ? { steer: 0, throttle: 0, brake: 1, handbrake: 0 } : driveByScript(d), route, CROSSOVER)
  expect(still).toMatchObject({ finished: false, setbacks: 11 })
}, 30000)

it('prefers the score, then finishing, then the time', () => {
  const exam = (score: number, time?: number, finished = true): Exam =>
    ({ score, finished: 5, obstaclesPassed: 1, full: time === undefined ? null : { finished, time, setbacks: 0 } })
  expect(isBetter(exam(0.8), exam(0.7, 200))).toBe(true)
  expect(isBetter(exam(0.7), exam(0.8))).toBe(false)
  expect(isBetter(exam(1, 220), exam(1))).toBe(true)
  expect(isBetter(exam(1, 220), exam(1, 480, false))).toBe(true)
  expect(isBetter(exam(1, 480, false), exam(1, 220))).toBe(false)
  expect(isBetter(exam(1, 210), exam(1, 220))).toBe(true)
  expect(isBetter(exam(1, 230), exam(1, 220))).toBe(false)
  expect(isBetter(exam(0.5), exam(0.5))).toBe(false)
})

it('a test that takes 500 s still counts as finished', () => {
  const route = { type: 'coast', seed: 906, weather: 'clear', obstacles: 'none' } as const
  const slow = (d: Drive) => ({ ...driveByScript(d), ...(d.car.u > 8 ? { throttle: 0 } : {}) })
  const run = runFull(slow, route, CROSSOVER)
  expect(run).toMatchObject({ finished: true, setbacks: 0 })
  expect(run.time).toBeGreaterThan(500)
}, 30000)

it('tests with the car and the road of the setup', () => {
  const seen = new Set<string>()
  const exam = examine(d => { seen.add(`${d.route.spec.type} ${d.spec.id}`); return driveByScript(d) },
    { ...setup, type: 'snow', car: 'jeep', obstacles: 'none' })
  expect([...seen]).toEqual(['snow jeep'])
  expect(exam.full).toMatchObject({ finished: true, setbacks: 0 })
}, 60000)

it('counts slow cars only when they were overtaken', () => {
  // Slower than the slow cars, in its own lane.
  const crawl = (d: Drive) => ({ ...driveByScript(d), ...(d.car.u > 8 ? { throttle: 0 } : {}) })
  for (const type of ['coast', 'circuit'] as const) {
    expect(examine(crawl, { ...setup, type, obstacles: 'traffic' }).obstaclesPassed, type).toBe(0)
  }
  const player = createKeyboardPlayer(1, 0.04)
  let input = { steer: 0, throttle: 0, brake: 0, handbrake: 0 }
  const overtake = examine(d => input = smoothInput(input, player(d), DT), { ...setup, type: 'circuit', obstacles: 'traffic' })
  expect(overtake.obstaclesPassed).toBeGreaterThan(0)
}, 30000)
