import { beforeEach, describe, expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { createKeyboardPlayer, recordDrive } from '../../src/core/keyboardPlayer'
import { rng } from '../../src/core/math'
import type { Taught } from '../../src/core/recording'
import { createStudent } from '../../src/core/student'
import type { FromWorker, Speed, Start } from '../../src/practice/messages'
import { createSession } from '../../src/practice/session'
import { DEFAULT_SENSORS } from '../../src/core/sensors'

const { recording } = recordDrive({ type: 'coast', seed: 1010, weather: 'clear', obstacles: 'some' }, CROSSOVER, createKeyboardPlayer(5, 0.04)).taught as Taught
let clock = 0, sent: FromWorker[] = []
beforeEach(() => { clock = 0; sent = [] })

const start = (over: Partial<Start> = {}): Start => ({
  kind: 'start', student: createStudent(rng(1), 'coast'), drives: [recording], own: recording.route,
  setup: { type: 'coast', weather: 'clear', obstacles: 'some', car: 'crossover', sensors: DEFAULT_SENSORS },
  teach: false, speed: 16, seed: 1, ...over
})
const session = (s: Start, now = () => clock) => createSession(s, m => sent.push(m), now)
const reports = () => sent.filter(m => m.kind === 'report')
const stages = () => sent.flatMap(m => m.kind === 'stage' ? [m.stage] : [])

/** Works with a clock that moves `tick` ms between calls, until `done`. Returns the time it took. */
function workUntil(s: ReturnType<typeof session>, done: () => boolean, tick = 20) {
  const from = clock
  for (let k = 0; k < 20000 && !done(); k++) {
    s.work()
    clock += tick
  }
  expect(done()).toBe(true)
  return clock - from
}

it('reports right after copying, then once per lesson', () => {
  // The clock jumps, so copying stops at its first check.
  let calls = 0
  const s = session(start({ teach: true }), () => stages().slice(-1)[0] === 'copying' ? (calls++ * 6000) : clock)
  workUntil(s, () => reports().length === 3)
  expect(reports().map(r => [r.student.lessons, r.copied])).toEqual([[0, true], [1, false], [2, false]])
  expect(reports()[0].student.drivesTaught).toBe(1)
  expect(stages().slice(0, 4)).toEqual(['copying', 'testing', 'driving', 'learning'])
}, 60000)

it('copying stops after 10 seconds of clock', () => {
  let calls = 0
  const s = session(start({ teach: true }), () => stages().slice(-1)[0] === 'copying' ? (calls++ * 1000) : clock)
  workUntil(s, () => reports().length === 1)
  expect(calls).toBeGreaterThan(9)
  expect(calls).toBeLessThan(14)
}, 60000)

it('without a new drive it goes straight to driving', () => {
  const s = session(start())
  workUntil(s, () => reports().length === 1)
  expect(reports()[0]).toMatchObject({ copied: false, student: { lessons: 1, drivesTaught: 0 } })
}, 60000)

it('reports at once how a tested AI does with another car or weather', () => {
  const { setup } = start(), rain = { ...setup, weather: 'rain', car: 'track' } as const
  const exam = { score: 1, finished: 5, obstaclesPassed: 3, full: { finished: true, time: 200, setbacks: 0 } }
  const student = { ...createStudent(rng(1), 'coast'), setup, bestExam: exam, latestScore: 1 }
  session(start({ student, setup: rain }))
  expect(reports()).toHaveLength(1)
  expect(reports()[0]).toMatchObject({ copied: false, student: { setup: rain, lessons: 0 } })
  expect(reports()[0].student.latestScore).toBeLessThan(1)

  sent = []
  session(start({ student }))
  expect(reports()).toHaveLength(0)
})

describe('speed', () => {
  /** One update is 1280 steps, so 25.6 s of driving. */
  const timeToLearning = (speed: Speed) => workUntil(session(start({ speed })), () => stages().includes('learning'))

  it('at 1x, 1 second of clock is 50 steps, and at 4x 200', () => {
    const slow = timeToLearning(1)
    expect(slow).toBeGreaterThan(25000)
    expect(slow).toBeLessThan(26500)
    sent = []
    const fast = timeToLearning(4)
    expect(fast).toBeGreaterThan(6200)
    expect(fast).toBeLessThan(6800)
  })

  it('64x drives 64 times as fast as the clock', () => {
    const fastest = timeToLearning(64)
    expect(fastest).toBeGreaterThan(380)
    expect(fastest).toBeLessThan(480)
  })

  it('can be changed while practising', () => {
    const s = session(start({ speed: 1 }))
    s.work()
    clock += 20
    s.setSpeed(16)
    expect(workUntil(s, () => stages().includes('learning'))).toBeLessThan(1800)
  })

  it('does not catch up after a 60 second gap', () => {
    const s = session(start({ speed: 1 }))
    workUntil(s, () => clock >= 1000)
    clock += 60000
    // Half a second at most is made up for, so there are more than 23 seconds to go.
    expect(workUntil(s, () => stages().includes('learning'))).toBeGreaterThan(23000)
  })

  it('says when to call again', () => {
    const s = session(start({ speed: 1 }))
    for (let k = 0; k < 5; k++) s.work()
    expect(s.work()).toBeGreaterThan(10)
    expect(s.work()).toBeLessThanOrEqual(20)
  })
})

it('sends the four cars on the player\'s road at most 30 times a second', () => {
  const s = session(start())
  const cars = () => sent.filter(m => m.kind === 'cars')
  workUntil(s, () => stages().includes('learning'), 5)
  expect(cars().length).toBeGreaterThan(4)
  expect(cars().length).toBeLessThanOrEqual(51)
  expect(cars()[0].cars).toHaveLength(32)
  expect(cars()[0].cars.every(Number.isFinite)).toBe(true)
})

it("sends the slow cars around each of the player's cars", () => {
  const route = { ...recording.route, obstacles: 'traffic' as const }, slowAt = (over: Partial<Start>) => {
    sent = []
    workUntil(session(start(over)), () => sent.some(m => m.kind === 'cars'), 5)
    const { cars, slow } = sent.find(m => m.kind === 'cars')!
    expect(slow).toHaveLength(4 * 3 * 4)
    return Array.from({ length: 4 }, (_, i) => Array.from({ length: 3 }, (_, k) => {
      const [x, , z] = slow.subarray((i * 3 + k) * 4)
      return Math.hypot(x - cars[i * 8], z - cars[i * 8 + 2])
    }))
  }
  expect(slowAt({}).flat().every(Number.isNaN)).toBe(true)
  for (const distances of slowAt({ own: route, setup: { ...start().setup, obstacles: 'traffic' } })) {
    expect(distances[0]).toBeLessThan(400)
    expect(distances.filter(Number.isFinite).length).toBeGreaterThan(1)
  }
}, 60000)
