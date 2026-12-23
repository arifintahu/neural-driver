import { expect, it } from 'vitest'
import { DT } from '../../src/core/drive'
import { createClock } from '../../src/game/loop'

it('takes as many steps as the elapsed time needs', () => {
  const clock = createClock()
  let steps = 0
  for (let k = 0; k < 60; k++) steps += clock.advance(1 / 60).steps
  expect(Math.abs(steps - 50)).toBeLessThanOrEqual(1)
})

it('slows down instead of jumping after a long gap', () => {
  const clock = createClock()
  expect(clock.advance(10).steps).toBe(5)
  expect(clock.advance(0).steps).toBe(0)
})

it('tells how far the time is between two steps', () => {
  const clock = createClock()
  for (const elapsed of [0.001, 0.013, 0.031, 0.5, 0.0199]) {
    const { alpha } = clock.advance(elapsed)
    expect(alpha).toBeGreaterThanOrEqual(0)
    expect(alpha).toBeLessThanOrEqual(1)
  }
})

it('drops leftover time on reset', () => {
  const clock = createClock()
  clock.advance(DT * 0.9)
  clock.reset()
  expect(clock.advance(DT * 0.5)).toEqual({ steps: 0, alpha: 0.5 })
})
