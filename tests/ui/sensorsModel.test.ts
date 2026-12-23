import { expect, it } from 'vitest'
import { DEFAULT_SENSORS } from '../../src/core/sensors'
import { VIEWS, viewLine } from '../../src/ui/sensorsModel'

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
