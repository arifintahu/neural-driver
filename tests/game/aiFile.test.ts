import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { rng } from '../../src/core/math'
import { createNets, weightsOf } from '../../src/core/pilot'
import { afterLesson, createStudent } from '../../src/core/student'
import { exportAi, importAi } from '../../src/game/aiFile'
import { Engine, type EngineConfig } from '../../src/nd/engine'
import { DEFAULT_SENSORS } from '../../src/core/sensors'

const student = afterLesson(createStudent(rng(1), 'coast'), weightsOf(createNets(rng(2))), {
  score: 1, finished: 5, obstaclesPassed: 4, full: { finished: true, time: 201.5, setbacks: 1 }
}, 40)

it('export and import give the same AI', () => {
  expect(importAi(exportAi(student))).toEqual(student)
})

it('can round the numbers for a smaller file', () => {
  const text = exportAi(student, 5), back = importAi(text)
  expect(text.length).toBeLessThan(exportAi(student).length * 0.7)
  if (typeof back === 'string') throw new Error(back)
  expect(back.latest.policy[0][3]).toBeCloseTo(student.latest.policy[0][3], 5)
})

const config: EngineConfig = {
  arch: [{ units: 24, act: 'tanh' }, { units: 16, act: 'tanh' }],
  init: 'he',
  beams: 16, fov: 3.4, range: 620,
  trackName: 'Winding', obstacleDensity: 0.06, obstacleSeed: 1,
  lr: 3e-4, gamma: 0.99, lam: 0.95, clip: 0.2,
  valueCoef: 0.5, entCoef: 0.01,
  rolloutSteps: 16, epochs: 2, minibatch: 32,
  showTrails: true, learning: true
}

it('a 2D model is oldVersion', () => {
  expect(importAi(JSON.stringify(new Engine(config).toJSON()))).toBe('oldVersion')
})

it('anything else is notAnAi', () => {
  const change = (over: object) => JSON.stringify({ ...JSON.parse(exportAi(student)), ...over })
  const broken = structuredClone(student)
  broken.latest.value[0][0] = NaN
  for (const text of [
    '', 'hello', '[]', 'null', '7', '{}', change({ kind: 'other' }), change({ version: 9 }), change({ latest: null }),
    change({ scores: ['x'] }), change({ milestones: [{ kind: 'unknown', lesson: 1 }] }), change({ setup: { type: 'moon' } }),
    change({ bestExam: { score: 'x' } }), exportAi(broken)
  ]) expect(importAi(text), text.slice(0, 40)).toBe('notAnAi')
})

it('accepts an AI saved by phase 2', () => {
  expect(importAi(readFileSync('tests/fixtures/phase-2-ai.json', 'utf8'))).toMatchObject({ route: 'coast', lessons: 1, setup: { car: 'crossover' } })
})

it('carries its route type, and rejects an unknown car, weather or type', () => {
  const setup = { type: 'snow', weather: 'night', obstacles: 'lots', car: 'suv', sensors: DEFAULT_SENSORS } as const
  const snow = { ...student, route: 'snow' as const, setup }
  expect(importAi(exportAi(snow))).toEqual(snow)
  for (const over of [{ type: 'moon' }, { weather: 'hail' }, { car: 'tank' }, { type: 'coast' }]) {
    expect(importAi(exportAi({ ...snow, setup: { ...setup, ...over } as never }))).toBe('notAnAi')
  }
  expect(importAi(exportAi({ ...snow, route: 'moon' as never }))).toBe('notAnAi')
})

it('keeps the best AIs for earlier sensors', () => {
  const several = { ...student, bySensors: { 'lidar,camera': student.best, none: student.latest } }
  expect(importAi(exportAi(several))).toEqual(several)
  const text = JSON.parse(exportAi(several))
  expect(importAi(JSON.stringify({ ...text, bySensors: { none: 'x' } }))).toBe('notAnAi')
})
