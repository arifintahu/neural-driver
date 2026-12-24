import { describe, expect, it } from 'vitest'
import type { Exam } from '../../src/core/exam'
import { rng } from '../../src/core/math'
import { createNets, weightsOf } from '../../src/core/pilot'
import type { Setup } from '../../src/core/practice'
import { afterCopy, afterLesson, canFinish, createStudent, hasTried, raceWon, readStudent, retest, type Student } from '../../src/core/student'
import { DEFAULT_SENSORS } from '../../src/core/sensors'

const setup: Setup = { type: 'coast', weather: 'clear', obstacles: 'some', car: 'crossover', sensors: DEFAULT_SENSORS }
const weights = (seed: number) => weightsOf(createNets(rng(seed)))
const exam = (score: number, over: Partial<Exam> = {}): Exam =>
  ({ score, finished: score === 1 ? 5 : 2, obstaclesPassed: 0, full: null, ...over })
const full = (time: number, setbacks = 0) => exam(1, { full: { finished: true, time, setbacks } })
const start = () => createStudent(rng(1), 'coast')
/** One lesson per score, each with its own weights. */
const lessons = (s: Student, scores: number[]) =>
  scores.reduce((s, score, i) => afterLesson(s, weights(100 + i), exam(score), 10), s)

it('starts blank', () => {
  expect(start()).toMatchObject({ lessons: 0, runs: 0, drivesTaught: 0, scores: [], milestones: [], bestExam: null, latestScore: null })
  expect(canFinish(start())).toBe(false)
})

it('counts drives, lessons and practice runs, and does not change what it was given', () => {
  const first = start()
  const taught = afterCopy(first, weights(2), exam(0.4))
  expect(first.drivesTaught).toBe(0)
  expect(taught).toMatchObject({ drivesTaught: 1, sinceTeaching: 0, lessons: 0, latestScore: 0.4, scores: [] })
  const later = lessons(taught, [0.5, 0.6])
  expect(later).toMatchObject({ lessons: 2, sinceTeaching: 2, runs: 20, latestScore: 0.6, scores: [0.5, 0.6] })
  expect(taught.scores).toEqual([])
  expect(afterCopy(later, weights(3), exam(0.7))).toMatchObject({ drivesTaught: 2, sinceTeaching: 0, lessons: 2 })
})

describe('never getting worse', () => {
  it('returns to the best after three bad lessons, not two', () => {
    const best = lessons(start(), [0.9]), two = lessons(best, [0.5, 0.5])
    expect(two.best).toBe(best.latest)
    expect(two.latest).not.toBe(two.best)
    const three = lessons(best, [0.5, 0.5, 0.5])
    expect(three.latest).toBe(best.best)
    expect(three.badLessons).toBe(0)
    expect(three.scores).toEqual([0.9, 0.5, 0.5, 0.5])
    expect(three.latestScore).toBe(0.9)
  })

  it('a good lesson resets the count', () => {
    const s = lessons(start(), [0.9, 0.5, 0.5, 0.85, 0.5, 0.5])
    expect(s.latest).not.toBe(s.best)
  })

  it('16 points below is bad and 14 is not', () => {
    expect(lessons(start(), [0.9, 0.74]).badLessons).toBe(1)
    expect(lessons(start(), [0.9, 0.76]).badLessons).toBe(0)
  })

  it('broken weights never become latest or best', () => {
    const good = lessons(start(), [0.4]), broken = weights(5)
    broken.policy[0][0] = NaN
    const after = afterLesson(good, broken, exam(1), 10)
    expect(after.latest).toBe(good.best)
    expect(after.best).toBe(good.best)
    expect(after).toMatchObject({ lessons: 2, scores: [0.4], latestScore: 0.4 })
    expect(afterCopy(good, broken, exam(1)).latest).toBe(good.best)
  })

  it('a slower full run does not replace the best at the same score', () => {
    const fast = afterLesson(start(), weights(2), full(200), 1)
    expect(afterLesson(fast, weights(3), full(210), 1).best).toBe(fast.best)
    expect(afterLesson(fast, weights(3), full(190), 1).best).not.toBe(fast.best)
    expect(canFinish(fast)).toBe(true)
  })

  it('a changed setup tests both versions and keeps the better one', () => {
    const s = { ...lessons(start(), [0.9, 0.8]), setup }
    let tested = 0
    const same = retest(s, { ...setup }, () => { tested++; return exam(0.1) })
    expect(tested).toBe(0)
    expect(same.best).toBe(s.best)
    const lots = retest(s, { ...setup, obstacles: 'lots' }, w => { tested++; return exam(w === s.latest ? 0.6 : 0.3) })
    expect(tested).toBe(2)
    expect(lots.best).toBe(s.latest)
    expect(lots.bestExam!.score).toBe(0.6)
    expect(lots.setup!.obstacles).toBe('lots')
  })

  it('an untested AI only takes over the setup', () => {
    expect(retest(start(), setup, () => { throw new Error('no test needed') }).setup).toEqual(setup)
  })
})

describe('milestones', () => {
  it('each appears once, with its lesson', () => {
    let s = afterLesson(start(), weights(1), exam(0.3), 1)
    expect(s.milestones).toEqual([])
    s = afterLesson(s, weights(2), exam(0.5, { obstaclesPassed: 3 }), 1)
    s = afterLesson(s, weights(3), full(230, 2), 1)
    s = afterLesson(s, weights(4), full(230, 0), 1)
    s = afterLesson(s, weights(5), full(230, 0), 1)
    s = raceWon(raceWon(s))
    expect(s.milestones).toEqual([
      { kind: 'obstacle', lesson: 2 }, { kind: 'fullRoute', lesson: 3 },
      { kind: 'noCrash', lesson: 4 }, { kind: 'fasterThanYou', lesson: 5 }
    ])
  })

  it('a faster time replaces the older one', () => {
    let s = afterLesson(start(), weights(1), full(230, 1), 1)
    s = afterLesson(s, weights(2), full(229.95, 1), 1)
    expect(s.milestones.some(m => m.kind === 'fasterThanItself')).toBe(false)
    s = afterLesson(s, weights(3), full(228, 1), 1)
    s = afterLesson(s, weights(4), full(225, 1), 1)
    const faster = s.milestones.filter(m => m.kind === 'fasterThanItself')
    expect(faster).toHaveLength(1)
    expect(faster[0].lesson).toBe(4)
    expect(faster[0].seconds).toBeCloseTo(3, 5)
  })
})

it('hasTried is false after a change of car, weather or obstacles', () => {
  const s = { ...lessons(start(), [0.9]), setup }
  expect(hasTried(s, { ...setup })).toBe(true)
  expect(hasTried({ ...start(), setup }, setup)).toBe(false)
  for (const change of [{ car: 'jeep' }, { weather: 'rain' }, { obstacles: 'lots' }] as const) {
    expect(hasTried(s, { ...setup, ...change })).toBe(false)
  }
})

it('another car is tested again before best is kept', () => {
  const s = { ...lessons(start(), [0.9]), setup }
  const jeep = retest(s, { ...setup, car: 'jeep' }, () => exam(0.2))
  expect(jeep.bestExam!.score).toBe(0.2)
  expect(afterLesson(jeep, weights(7), exam(0.5), 1).best).not.toBe(s.best)
})

it('a new type starts with the given weights and no scores', () => {
  const from = lessons(start(), [0.9]).best, snow = createStudent(rng(1), 'snow', from)
  expect(snow).toMatchObject({ route: 'snow', bestExam: null, lessons: 0, scores: [], milestones: [], drivesTaught: 0 })
  expect(snow.latest).toBe(from)
  expect(snow.best).toBe(from)
})

describe('sensors', () => {
  const tried = { ...lessons(start(), [0.9, 0.8]), setup }
  const saved = (over: object) => ({ ...tried, setup: { ...setup, sensors: 'all', ...over } })
  const noRadar = { ...setup, sensors: { ...DEFAULT_SENSORS, radar: false } }

  it('others count as not tried, and test both versions again', () => {
    expect(hasTried(tried, { ...setup, sensors: { ...DEFAULT_SENSORS } })).toBe(true)
    expect(hasTried(tried, noRadar)).toBe(false)
    let tested = 0
    const after = retest(tried, noRadar, w => { tested++; return exam(w === tried.best ? 0.5 : 0.2) })
    expect(tested).toBe(2)
    expect(after).toMatchObject({ setup: noRadar, bestExam: { score: 0.5 }, latestScore: 0.2, lessons: 2 })
    expect([after.best, after.latest]).toEqual([tried.best, tried.latest])
  })

  it('an AI from before the sensor screen keeps its results in clear weather', () => {
    const read = readStudent(saved({}))!
    expect(read).toEqual(tried)
    expect(hasTried(read, setup)).toBe(true)
  })

  it('and is tested again in any other weather, whatever is switched on', () => {
    for (const weather of ['rain', 'fog', 'night'] as const) {
      const read = readStudent(saved({ weather, car: 'suv' }))!
      expect(read.setup!.car).toBe('suv')
      for (const close of [true, false]) {
        expect(hasTried(read, { ...setup, weather, car: 'suv', sensors: { ...DEFAULT_SENSORS, close } })).toBe(false)
      }
      // It is saved and read once more before it is tested.
      expect(readStudent(read)).toEqual(read)
    }
  })

  it('must be on or off', () => {
    expect(readStudent(tried)).toEqual(tried)
    expect(readStudent({ ...tried, setup: null })).toEqual({ ...tried, setup: null })
    for (const sensors of ['some', undefined, { ...DEFAULT_SENSORS, lidar: 'yes' }]) expect(readStudent(saved({ sensors }))).toBeNull()
  })
})

describe('going back to earlier sensors', () => {
  const noSensors = { ...setup, sensors: { lidar: false, camera: false, radar: false, close: false } }
  const onlyLidar = { ...setup, sensors: { ...noSensors.sensors, lidar: true } }
  const good = { ...lessons(start(), [0.9]), setup }
  /** The first AI is good with the first sensors. Whatever else is tested is poor. */
  const test = (at: Setup) => (w: Student['best']) => exam(at === setup && w === good.best ? 0.9 : 0.1)

  it('brings back the best AI for them, also when practice replaced it', () => {
    let s = lessons(retest(good, noSensors, test(noSensors)), [0.2, 0.3])
    expect(s.best).not.toBe(good.best)
    s = lessons(retest(s, onlyLidar, test(onlyLidar)), [0.4])
    const back = retest(readStudent(structuredClone(s))! && s, setup, test(setup))
    expect(back.best).toBe(good.best)
    expect(back).toMatchObject({ latest: good.best, latestScore: 0.9, bestExam: { score: 0.9 }, lessons: 4 })
  })

  it('refuses a damaged one', () => {
    const s = retest(good, noSensors, test(noSensors))
    expect(readStudent(s)).toEqual(s)
    expect(readStudent({ ...s, bySensors: { x: 'y' } })).toBeNull()
    expect(readStudent({ ...s, bySensors: 3 })).toBeNull()
  })
})
