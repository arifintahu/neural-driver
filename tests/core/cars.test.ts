import { describe, expect, it } from 'vitest'
import { carById, CARS, CROSSOVER } from '../../src/core/cars'
import { createDrive, stepDrive } from '../../src/core/drive'
import { createKeyboardPlayer } from '../../src/core/keyboardPlayer'
import { WIDEST_CAR } from '../../src/core/obstacles'
import { ROUTE_TYPES } from '../../src/core/route'
import { driveByScript } from '../../src/core/scriptedDriver'
import { readInputs } from '../../src/core/sensors'

const pairs = ROUTE_TYPES.flatMap(type => CARS.map(car => [type, car.id] as const))

it('has five cars, in the order of the garage', () => {
  expect(CARS.map(c => c.id)).toEqual(['suv', 'mpv', 'jeep', 'crossover', 'track'])
  expect(carById('crossover')).toBe(CROSSOVER)
  for (const car of CARS) expect(car.width).toBeLessThanOrEqual(WIDEST_CAR)
})

it('inputs 31 to 34 stay within -1 and 1 for every car', () => {
  for (const car of CARS) {
    const seen = readInputs(createDrive({ type: 'coast', seed: 1, weather: 'clear', obstacles: 'none' }, car, false))
    for (let i = 31; i < 35; i++) expect(Math.abs(seen[i])).toBeLessThanOrEqual(1)
  }
})

describe('on every road', () => {
  it.each(pairs)('%s: %s finishes with the script', (type, id) => {
    const d = createDrive({ type, seed: 1, weather: 'clear', obstacles: 'none' }, carById(id), false)
    while (d.status !== 'finished' && d.time < 720) stepDrive(d, driveByScript(d))
    expect(d.status).toBe('finished')
    expect(d.events.map(e => e.kind)).toEqual(['finish'])
  }, 20000)

  it.each(pairs)('%s: help keeps the %s on the road', (type, id) => {
    const d = createDrive({ type, seed: 1, weather: 'clear', obstacles: 'none' }, carById(id), true)
    const player = createKeyboardPlayer(5, 0.04)
    while (d.status !== 'finished' && d.time < 720) stepDrive(d, player(d))
    expect(d.status).toBe('finished')
    expect(d.events.filter(e => e.kind === 'offRoute')).toEqual([])
  }, 20000)
})
