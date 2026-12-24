import { expect, it } from 'vitest'
import { rng } from '../../src/core/math'
import { createNets, weightsOf } from '../../src/core/pilot'
import { DEFAULT_SENSORS, INPUTS } from '../../src/core/sensors'
import { createStudent } from '../../src/core/student'
import { brainGroups, brainText, brightness, pedalWord, steeringWord, strongest } from '../../src/ui/brainModel'

const NONE = { lidar: false, camera: false, radar: false, close: false }
const blank = createStudent(rng(1), 'coast')
const taught = { ...blank, bestExam: { score: 0.5, finished: 0, obstaclesPassed: 0, full: null } }

it('the groups cover all 35 numbers once', () => {
  const all = brainGroups(DEFAULT_SENSORS).flatMap(g => Array.from({ length: g.count }, (_, k) => g.from + k))
  expect(all).toEqual(Array.from({ length: INPUTS }, (_, k) => k))
})

it('marks the sensors that are off, and the car always knows itself', () => {
  const on = (s: typeof NONE) => brainGroups(s).filter(g => g.on).map(g => g.id)
  expect(on(DEFAULT_SENSORS)).toEqual(['lidar', 'camera', 'radar', 'self'])
  expect(on(NONE)).toEqual(['self'])
})

it('draws the three strongest real connections into every dot', () => {
  const w = weightsOf(createNets(rng(4))), lines = strongest(w)
  expect(lines).toHaveLength(3 * (24 + 16 + 2))
  for (const [layer, inputs, outputs] of [[0, 35, 24], [1, 24, 16], [2, 16, 2]] as const) {
    const all = w.policy[layer * 2]
    for (let to = 0; to < outputs; to++) {
      const wanted = Array.from(all.slice(to * inputs, (to + 1) * inputs)).sort((a, b) => Math.abs(b) - Math.abs(a)).slice(0, 3)
      const drawn = lines.filter(l => l.layer === layer && l.to === to)
      expect(drawn.map(l => l.weight)).toEqual(wanted)
      for (const l of drawn) expect(all[to * inputs + l.from]).toBe(l.weight)
    }
  }
})

it('something near is bright, and nothing seen is dark', () => {
  const inputs = new Float32Array(INPUTS)
  inputs.fill(1, 0, 16)
  inputs[3] = 0.2
  inputs[16] = -0.6
  inputs[18] = 1
  inputs.fill(1, 20, 30)
  const bright = brightness(inputs)
  expect([bright[0], bright[18], bright[25]]).toEqual([0, 0, 0])
  expect(bright[3]).toBeCloseTo(0.8)
  expect(bright[16]).toBeCloseTo(0.6)
})

it('says how much it reads, and when it has learned nothing', () => {
  expect(brainText(taught, DEFAULT_SENSORS)).toMatchObject({ empty: false, title: 'Inside your AI\'s brain' })
  expect(brainText(taught, DEFAULT_SENSORS).line).toBe(
    'It reads 25 numbers, 50 times a second, and turns them into steering and pedals. Practice changes how strongly the dots are connected.')
  expect(brainText(taught, NONE).line).toContain('It reads 5 numbers')
  expect(brainText(blank, DEFAULT_SENSORS)).toMatchObject({
    empty: true, line: 'It has not learned anything yet, so it drives at random. Drive a road and teach it.'
  })
})

it('says what it does', () => {
  expect([-0.5, 0.01, 0.5].map(steeringWord)).toEqual(['Steering left', 'Going straight', 'Steering right'])
  expect([-0.5, 0.01, 0.5].map(pedalWord)).toEqual(['Braking', 'Rolling', 'Accelerating'])
})
