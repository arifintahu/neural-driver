// A player who holds "up" and taps left and right, with a slow reaction. The scripted driver steers
// smoothly and cannot show how the car feels on a keyboard.

import { expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { createDrive, stepDrive } from '../../src/core/drive'
import { wrapPi } from '../../src/core/math'
import { pointAt } from '../../src/core/route'

function setbacks(seed: number, reactionSteps: number): number {
  const d = createDrive({ type: 'coast', seed, weather: 'clear', obstacles: 'some' }, CROSSOVER, true)
  const keys = { left: false, right: false, up: true, down: false, handbrake: false }
  for (let k = 0; k < 20000 && d.status !== 'finished'; k++) {
    if (k % reactionSteps === 0) {
      const aim = pointAt(d.route, d.place.s + 8 + 0.7 * d.car.u, -2)
      const expected = d.car.h - 0.25 * d.car.r
      const turn = wrapPi(Math.atan2(aim.x - d.car.x, aim.z - d.car.z) - expected)
      keys.right = turn < -0.05
      keys.left = turn > 0.05
    }
    stepDrive(d, keys)
  }
  expect(d.status).toBe('finished')
  return d.events.length - 1
}

it('lets a beginner finish with driving help on, with hardly any setbacks', () => {
  for (const reaction of [5, 10, 15]) {
    let total = 0
    for (let seed = 1; seed <= 8; seed++) total += setbacks(seed, reaction)
    expect(total / 8, `reaction ${reaction * 20} ms`).toBeLessThanOrEqual(2)
  }
}, 30000)
