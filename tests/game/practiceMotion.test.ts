import { expect, it } from 'vitest'
import { createPracticeMotion } from '../../src/game/practiceMotion'

/** Four cars. Each is [z, attempt], on a road along z. */
const cars = (...list: [z: number, attempt: number][]) =>
  Float32Array.from(list.flatMap(([z, attempt]) => [0, 0, z, 0, 0, 0, 0, attempt]))
/** For each of the four cars the places along the road of up to 3 slow cars. */
const slowCars = (...list: number[][]) =>
  Float32Array.from(list.flatMap(places => [0, 1, 2].flatMap(k => k < places.length ? [2, 0, places[k], 0] : [NaN, NaN, NaN, NaN])))
const none = slowCars([], [], [], [])
const make = () => createPracticeMotion((_, z) => z)

it('has nothing to show before the first message', () => {
  expect(make().at(0)).toBeNull()
})

it('moves smoothly between messages', () => {
  const m = make()
  m.add({ cars: cars([10, 1], [20, 1], [30, 1], [40, 1]), slow: none, time: 0 }, 1000)
  m.add({ cars: cars([20, 1], [20, 1], [30, 1], [40, 1]), slow: none, time: 100 }, 1100)
  expect(m.at(1100)!.cars[0].z).toBeCloseTo(10, 5)
  expect(m.at(1150)!.cars[0].z).toBeCloseTo(15, 5)
  expect(m.at(1150)!.cars[0].u).toBeCloseTo(100, 3)
  expect(m.at(1900)!.cars[0].z).toBeCloseTo(20, 5)
  expect(m.at(1900)!.cars[0].u).toBe(0)
})

it('does not slide a car to its next attempt', () => {
  const m = make()
  m.add({ cars: cars([10, 1], [20, 1], [30, 1], [40, 1]), slow: none, time: 0 }, 1000)
  m.add({ cars: cars([900, 2], [20, 1], [30, 1], [40, 1]), slow: none, time: 100 }, 1100)
  expect(m.at(1150)!.cars[0].z).toBe(900)
})

it('follows one car until its attempt ends, then the one furthest along', () => {
  const m = make()
  m.add({ cars: cars([10, 1], [20, 1], [40, 1], [30, 1]), slow: none, time: 0 }, 1000)
  expect(m.at(1000)!.follow).toBe(2)
  m.add({ cars: cars([10, 1], [90, 1], [41, 1], [30, 1]), slow: none, time: 100 }, 1100)
  expect(m.at(1100)!).toMatchObject({ follow: 2, jumped: false })
  m.add({ cars: cars([10, 1], [90, 1], [5, 2], [30, 1]), slow: none, time: 200 }, 1200)
  expect(m.at(1200)!).toMatchObject({ follow: 1, jumped: true })
  expect(m.at(1210)!.jumped).toBe(false)
})

it('shows the slow cars around the followed car, and moves them smoothly', () => {
  const m = make(), at = (now: number) => m.at(now)!.slow.map(({ x, z }) => [x, z])
  m.add({ cars: cars([10, 1], [50, 1], [30, 1], [40, 1]), slow: slowCars([99], [80, 230], [], []), time: 0 }, 1000)
  expect(at(1000)).toEqual([[2, 80], [2, 230]])
  // They come in another order now, and one is new.
  m.add({ cars: cars([10, 1], [60, 1], [30, 1], [40, 1]), slow: slowCars([99], [232, 82, 400], [], []), time: 100 }, 1100)
  expect(at(1150)).toEqual([[2, 231], [2, 81], [2, 400]])
  // The followed car starts again, so another one is followed.
  m.add({ cars: cars([10, 1], [5, 2], [30, 1], [40, 1]), slow: slowCars([99], [20], [], [70]), time: 200 }, 1200)
  expect(m.at(1200)).toMatchObject({ follow: 3 })
  expect(at(1250)).toEqual([[2, 70]])
})
