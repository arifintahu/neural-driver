import { expect, it } from 'vitest'
import type { Drive } from '../../src/core/drive'
import { createRace } from '../../src/core/race'

const at = (s: number, time: number, penalty = 0) =>
  ({ place: { s }, route: { startS: 20 }, time, penalty }) as Drive

it('is null before both have passed the first mark', () => {
  const race = createRace()
  expect(race.gap()).toBeNull()
  race.step(at(31, 2), at(29, 2))
  expect(race.gap()).toBeNull()
})

it('is the time between the cars at the same place, positive when the AI is ahead', () => {
  const race = createRace()
  race.step(at(25, 1), at(31, 1))
  race.step(at(31, 1.8), at(45, 1.8))
  expect(race.gap()).toBeCloseTo(0.8, 6)
  const other = createRace()
  other.step(at(31, 1), at(25, 1))
  other.step(at(45, 1.8), at(31, 1.8))
  expect(other.gap()).toBeCloseTo(-0.8, 6)
})

it('counts penalties, and being put back does not change marks already passed', () => {
  const race = createRace()
  race.step(at(31, 1), at(31, 1.5))
  race.step(at(21, 2, 3), at(31, 2))
  expect(race.gap()).toBeCloseTo(-0.5, 6)
  race.step(at(31, 3, 3), at(31, 3))
  expect(race.gap()).toBeCloseTo(-0.5, 6)
  race.step(at(41, 4, 3), at(41, 4))
  expect(race.gap()).toBeCloseTo(3, 6)
})
