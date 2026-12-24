// The scripted driver steers smoothly and cannot show how the car feels on a keyboard.

import { expect, it } from 'vitest'
import { carById, CROSSOVER } from '../../src/core/cars'
import { createKeyboardPlayer, recordDrive } from '../../src/core/keyboardPlayer'

function setbacks(seed: number, reactionSteps: number): number {
  const { drive, taught } = recordDrive({ type: 'coast', seed, weather: 'clear', obstacles: 'some' }, CROSSOVER, createKeyboardPlayer(reactionSteps, 0.05))
  expect(drive.status).toBe('finished')
  expect(taught).toHaveProperty('recording')
  return drive.events.length - 1
}

it('lets a beginner finish with driving help on, with hardly any setbacks', () => {
  for (const reaction of [5, 10, 15]) {
    let total = 0
    for (let seed = 1; seed <= 8; seed++) total += setbacks(seed, reaction)
    expect(total / 8, `reaction ${reaction * 20} ms`).toBeLessThanOrEqual(2)
  }
}, 30000)

it('drives as before when there are no slow cars', () => {
  const { drive } = recordDrive({ type: 'coast', seed: 1, weather: 'clear', obstacles: 'some' }, CROSSOVER, createKeyboardPlayer(5, 0.04))
  expect(drive.steps).toBe(9359)
})

it('overtakes slow cars', () => {
  for (const [type, car] of [['coast', 'crossover'], ['circuit', 'track'], ['snow', 'suv']] as const) {
    let clean = 0
    for (let seed = 1000; seed < 1010; seed++) {
      const { drive } = recordDrive({ type, seed, weather: 'clear', obstacles: 'traffic' }, carById(car), createKeyboardPlayer(5, 0.04))
      if (drive.status === 'finished' && drive.penalty === 0) clean++
      if (type === 'coast') expect(drive.traffic.some(t => t.s < drive.place.s), `seed ${seed}`).toBe(true)
    }
    expect(clean, type).toBeGreaterThanOrEqual(8)
  }
}, 60000)
