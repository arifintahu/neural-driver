import { expect, it } from 'vitest'
import type { Exam } from '../../src/core/exam'
import { rng } from '../../src/core/math'
import { createStudent, type Student } from '../../src/core/student'
import type { Setup } from '../../src/core/practice'
import { practiceModel as modelFor, seesWith, setupLine, stoppedLine, type PracticeStage } from '../../src/ui/practiceModel'
import { DEFAULT_SENSORS } from '../../src/core/sensors'

const setup: Setup = { type: 'coast', weather: 'clear', obstacles: 'some', car: 'crossover', sensors: DEFAULT_SENSORS }
const practiceModel = (s: Student, stage: PracticeStage) => modelFor(s, stage, setup)
const blank: Student = { ...createStudent(rng(1), 'coast'), setup }
const exam = (score: number, time?: number): Exam =>
  ({ score, finished: 0, obstaclesPassed: 0, full: time ? { finished: true, time, setbacks: 0 } : null })
const student = (over: Partial<Student>): Student => ({ ...blank, drivesTaught: 1, ...over })
const at = (latest: number, best = latest, time?: number) => student({ latestScore: latest, bestExam: exam(best, time) })

it('headline follows the latest score', () => {
  expect(practiceModel(blank, 'copying').headline).toBe('Your AI is watching your drive')
  expect(practiceModel(at(0.71), 'driving').headline).toBe('Your AI now gets 71% of the way')
  expect(practiceModel(at(1, 1, 200), 'driving').headline).toBe('Your AI finishes the road')
  expect(practiceModel(at(0.6, 1, 200), 'driving').headline).toBe('Your AI now gets 60% of the way')
  expect(practiceModel(blank, null).headline).toBe('Your AI is getting ready')
})

it('claims nothing about a car or weather that was not tested yet', () => {
  const rain: Setup = { ...setup, weather: 'rain', car: 'track' }
  for (const stage of [null, 'testing', 'driving', 'learning'] as const) {
    expect(modelFor(at(1, 1, 200), stage, rain)).toMatchObject({ headline: 'Your AI is getting ready', best: null })
    expect(modelFor(at(0.3, 0.9), stage, rain)).toMatchObject({ headline: 'Your AI is getting ready', best: null, clumsy: false })
  }
  expect(modelFor(at(1, 1, 200), 'copying', rain).headline).toBe('Your AI is watching your drive')
})

it('never rounds up to a finished road', () => {
  expect(practiceModel(at(0.996), 'driving').headline).toBe('Your AI now gets 99% of the way')
  expect(practiceModel(at(1), 'driving').headline).toBe('Your AI now gets 99% of the way')
})

it('says when an earlier version is better', () => {
  expect(practiceModel(at(0.71, 0.92), 'driving').best).toBe('Its best is 92%, and that version drives for you.')
  expect(practiceModel(at(0.71, 1, 200), 'driving').best).toBe('Its best version finishes the road, and that one drives for you.')
  expect(practiceModel(at(0.71, 0.712), 'driving').best).toBeNull()
})

it('calls clumsy driving normal before 50%', () => {
  expect(practiceModel(at(0.49), 'driving').clumsy).toBe(true)
  expect(practiceModel(at(0.5), 'driving').clumsy).toBe(false)
})

it('shows the last 16 lessons', () => {
  const model = practiceModel(student({ latestScore: 0.2, lessons: 20, scores: Array.from({ length: 20 }, (_, i) => i / 20) }), 'driving')
  expect(model.bars).toHaveLength(16)
  expect(model.bars[0]).toEqual({ lesson: 5, score: 0.2 })
  expect(model.bars[15].lesson).toBe(20)
  expect(practiceModel(student({ latestScore: 0.5, lessons: 2, scores: [0.996, 1] }), 'driving').barsText)
    .toBe('Share of the way after each lesson. Lesson 1: 99%. Lesson 2: 100%.')
})

it('lists what it has learned, the newest first', () => {
  const model = practiceModel(student({
    milestones: [
      { kind: 'obstacle', lesson: 0 }, { kind: 'fullRoute', lesson: 3 }, { kind: 'noCrash', lesson: 4 },
      { kind: 'fasterThanItself', lesson: 6, seconds: 2.06 }, { kind: 'fasterThanYou', lesson: 6 }
    ]
  }), 'driving')
  expect(model.learned).toEqual([
    { when: 'Lesson 6', what: 'Beat you on the same road' },
    { when: 'Lesson 6', what: 'Beat its own best time by 2.1 seconds' },
    { when: 'Lesson 4', what: 'Drove the whole road without a crash' },
    { when: 'Lesson 3', what: 'Finished the whole road' },
    { when: 'Before lesson 1', what: 'Passed its first obstacle' }
  ])
})

it('counts drives and runs, also in the singular', () => {
  const learnedFrom = (over: Partial<Student>) => practiceModel(student(over), 'driving').learnedFrom
  expect(learnedFrom({ drivesTaught: 6, runs: 412 })).toBe('Learned from 6 of your drives, then 412 practice runs.')
  expect(learnedFrom({ drivesTaught: 1, runs: 1 })).toBe('Learned from 1 of your drives, then 1 practice run.')
  expect(learnedFrom({ drivesTaught: 0 })).toBe('It copies your drive first, then it practises on its own.')
  expect(learnedFrom({ drivesTaught: 0, copiedFrom: 1, runs: 9 })).toBe('Started as the ready-made driver, then 9 practice runs.')
  expect(learnedFrom({ drivesTaught: 2, copiedFrom: 1, runs: 9 }))
    .toBe('Started as the ready-made driver. Learned from 2 of your drives, then 9 practice runs.')
})

it('says what is kept when practice stops', () => {
  expect(stoppedLine(student({ lessons: 7 }))).toBe('Practice stopped. Your AI keeps what it learned up to lesson 7.')
  expect(stoppedLine(blank)).toBe('Practice stopped before the first lesson was over.')
})

it('describes the setup', () => {
  const road = { type: 'coast', seed: 1, weather: 'clear', obstacles: 'some' } as const
  expect(setupLine({ car: 'crossover', route: road })).toBe('Coast road, crossover, clear weather, some obstacles')
  expect(setupLine({ car: 'track', route: { ...road, type: 'circuit', weather: 'night', obstacles: 'none' } }))
    .toBe('Grand Prix circuit, track car, night, no obstacles')
  expect(setupLine({ car: 'suv', route: { ...road, type: 'snow', weather: 'rain', obstacles: 'lots' } }))
    .toBe('Snow pass, SUV, snowfall, lots of obstacles')
  expect(setupLine({ car: 'jeep', route: { ...road, type: 'forest', weather: 'rain' } })).toBe('Forest trail, off-roader, rain, some obstacles')
})

it('uses no research words', () => {
  const text = JSON.stringify([
    practiceModel(at(0.3, 0.9), 'learning'), practiceModel(at(0.3), 'testing'), practiceModel(blank, 'copying')
  ])
  expect(text).not.toMatch(/PPO|policy|reward|epoch|weights|gradient|neural net/i)
})

it('names the sensors it practises with', () => {
  const none = { lidar: false, camera: false, radar: false, close: false }
  expect(seesWith(DEFAULT_SENSORS)).toBe('It sees with lidar, camera and radar.')
  expect(seesWith({ ...none, close: true })).toBe('It sees with close range.')
  expect(seesWith(none)).toBe('All its sensors are off.')
})
