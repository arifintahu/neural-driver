import { expect, it } from 'vitest'
import { DEFAULT_SENSORS } from '../../src/core/sensors'
import { sensorsModel, VIEWS, viewLine } from '../../src/ui/sensorsModel'

const ALL = { ...DEFAULT_SENSORS, close: true }

it('has one line for each view', () => {
  expect(VIEWS.map(v => [v.name, viewLine(v.id, ALL)])).toEqual([
    ['Road only', 'Just the road, the way you see it.'],
    ['Distances', 'How far it is to the nearest edge or obstacle. Orange means close.'],
    ['Lidar', 'Laser points measure the shape of everything nearby. Orange points are obstacles.'],
    ['Camera', 'Finds the road, its edges and the objects on it. Fog cuts its reach in half.'],
    ['Radar', 'Spots cars and which side they are on, even in fog. It misses cones.'],
    ['Close range', 'Covers the last 5 metres around the car, for tight gaps.']
  ])
})

it('a sensor that is off says so', () => {
  const off = 'This sensor is off. Your AI drives without it.'
  expect(viewLine('close', DEFAULT_SENSORS)).toBe(off)
  expect(viewLine('lidar', { ...ALL, lidar: false })).toBe(off)
  expect(viewLine('distances', { ...ALL, lidar: false })).toBe(off)
  expect(viewLine('road', { lidar: false, camera: false, radar: false, close: false })).toBe('Just the road, the way you see it.')
})

const NONE = { lidar: false, camera: false, radar: false, close: false }

it('describes the four sensors', () => {
  expect(sensorsModel(DEFAULT_SENSORS).sensors.map(s => [`${s.name}, ${s.reach}`, s.line, s.on])).toEqual([
    ['Lidar, 35 m', 'Exact shapes ahead and to the sides. Weaker in rain and fog.', true],
    ['Camera, 50 m', 'Reads the road and the next bend. Fog cuts its reach in half.', true],
    ['Radar, 70 m', 'Tracks other cars in any weather. Misses cones.', true],
    ['Close range, 5 m', 'Helps in tight gaps and next to rocks.', false]
  ])
})

it('the default reads 25 numbers, and the count follows the switches', () => {
  const count = (on: typeof ALL) => sensorsModel(on).count
  expect(count(DEFAULT_SENSORS)).toBe('Your AI reads 25 numbers, 50 times a second. After a change it needs practice.')
  expect(count(ALL)).toContain('reads 35 numbers')
  expect(count({ ...NONE, radar: true })).toContain('reads 7 numbers')
  expect(count(NONE)).toBe('Your AI only knows its own speed and its car. It reads 5 numbers, 50 times a second.')
})

it('says how well it sees in each weather', () => {
  const words = (on: typeof ALL) => sensorsModel(on).weather.map(w => `${w.name} ${w.word}`)
  expect(words(DEFAULT_SENSORS)).toEqual(['Clear Great', 'Rain Good', 'Fog Fair', 'Night Good'])
  expect(words(NONE)).toEqual(['Clear Blind', 'Rain Blind', 'Fog Blind', 'Night Blind'])
  expect(words({ ...NONE, close: true })[0]).toBe('Clear Poor')
  expect(sensorsModel(ALL).weather.map(w => w.share)).toEqual([1, 7 / 9, 5 / 9, 7 / 9])
})

it('uses no research words', () => {
  const text = JSON.stringify([sensorsModel(ALL), sensorsModel(NONE), VIEWS])
  expect(text).not.toMatch(/PPO|policy|reward|epoch|weights|gradient|neural net|input|tensor/i)
})
