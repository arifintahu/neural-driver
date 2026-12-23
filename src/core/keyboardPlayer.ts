// A player who holds "up" and taps left and right, for tests and for training the ready-made driver.

import { CROSSOVER } from './cars'
import type { RawInput } from './controls'
import { createDrive, stepDrive, type Drive } from './drive'
import { wrapPi } from './math'
import { createRecorder, type Refusal, type Taught } from './recording'
import { pointAt } from './route'

export function createKeyboardPlayer(reactionSteps: number, deadZone: number): (d: Drive) => RawInput {
  const keys = { left: false, right: false, up: true, down: false, handbrake: false }
  let step = 0
  return d => {
    if (step++ % reactionSteps === 0) {
      const aim = pointAt(d.route, d.place.s + 8 + 0.7 * d.car.u, -2)
      const expected = d.car.h - 0.25 * d.car.r
      const turn = wrapPi(Math.atan2(aim.x - d.car.x, aim.z - d.car.z) - expected)
      keys.right = turn < -deadZone
      keys.left = turn > deadZone
    }
    return keys
  }
}

export function recordDrive(seed: number, player: (d: Drive) => RawInput): { drive: Drive; taught: Taught | Refusal } {
  const drive = createDrive({ type: 'coast', seed, weather: 'clear', obstacles: 'some' }, CROSSOVER, true)
  const recorder = createRecorder()
  for (let k = 0; k < 20000 && drive.status !== 'finished'; k++) {
    recorder.before(drive)
    recorder.after(drive, stepDrive(drive, player(drive)))
  }
  return { drive, taught: recorder.finish(drive) }
}
