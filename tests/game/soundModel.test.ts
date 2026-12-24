import { expect, it } from 'vitest'
import { carById, type CarId } from '../../src/core/cars'
import { createDrive, stepDrive } from '../../src/core/drive'
import { crashVolume, soundOf } from '../../src/game/soundModel'

const at = (u: number, over: object = {}, car: CarId = 'crossover', type: 'coast' | 'forest' = 'coast') => {
  const d = createDrive({ type, seed: 3, weather: 'clear', obstacles: 'none' }, carById(car), false)
  Object.assign(d.car, { u, ...over })
  return d
}

it('a standing car idles', () => {
  const { engineHz, engineVolume, tyreVolume } = soundOf(at(0))
  expect(engineHz).toBeGreaterThan(25)
  expect(engineHz).toBeLessThan(40)
  expect([engineVolume, tyreVolume]).toEqual([0.25, 0])
})

it('the engine rises with speed and drops at each of the four gear changes', () => {
  let drops = 0
  for (let u = 0.1; u < 60; u += 0.1) if (soundOf(at(u)).engineHz < soundOf(at(u - 0.1)).engineHz) drops++
  expect(drops).toBe(4)
  expect(soundOf(at(8)).engineHz).toBeGreaterThan(soundOf(at(2)).engineHz * 1.5)
})

it('is louder at full throttle', () => {
  const d = at(20)
  d.applied = { steer: 0, throttle: 1, brake: 0, handbrake: 0 }
  expect(soundOf(d).engineVolume).toBeCloseTo(0.6)
})

it('driving straight makes no tyre sound, sliding does', () => {
  expect(soundOf(at(30)).tyreVolume).toBe(0)
  const slow = soundOf(at(20, { v: 2 })).tyreVolume, fast = soundOf(at(20, { v: -6 })).tyreVolume
  expect(slow).toBeGreaterThan(0)
  expect(fast).toBeGreaterThan(slow)
  expect(fast).toBeLessThanOrEqual(1)
})

it('rumbles softly on loose ground', () => {
  const { loose, tyreVolume } = soundOf(at(20, {}, 'crossover', 'forest'))
  expect(loose).toBe(true)
  expect(tyreVolume).toBeGreaterThan(0)
  expect(tyreVolume).toBeLessThan(0.3)
  expect(soundOf(at(0, {}, 'crossover', 'forest')).tyreVolume).toBe(0)
})

it('the van sounds lower than the track car', () => {
  const van = soundOf(at(20, {}, 'mpv')).engineHz, track = soundOf(at(20, {}, 'track')).engineHz
  expect(van).toBeLessThan(track)
  expect(van).toBeGreaterThanOrEqual(track * 0.75)
})

it('a crash is louder with speed', () => {
  expect([crashVolume(0), crashVolume(200)]).toEqual([0, 1])
  expect(crashVolume(10)).toBeLessThan(crashVolume(20))
})

it('all values are finite over a whole drive with crashes', () => {
  const d = createDrive({ type: 'forest', seed: 5, weather: 'rain', obstacles: 'lots' }, carById('suv'), false)
  for (let k = 0; k < 6000; k++) {
    stepDrive(d, { left: k % 90 < 30, right: k % 70 < 20, up: true, down: k % 200 < 10, handbrake: k % 300 < 20 })
    const { engineHz, engineVolume, tyreVolume } = soundOf(d)
    for (const n of [engineHz, engineVolume, tyreVolume]) expect(Number.isFinite(n) && n >= 0).toBe(true)
  }
  expect(d.events.length).toBeGreaterThan(1)
})
