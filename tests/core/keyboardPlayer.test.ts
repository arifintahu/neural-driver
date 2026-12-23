// The scripted driver steers smoothly and cannot show how the car feels on a keyboard.

import { expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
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
