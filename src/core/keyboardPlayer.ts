// A player who holds "up", taps left and right and overtakes slow cars, for tests and for training the ready-made driver.

import type { CarSpec } from './cars'
import type { RawInput } from './controls'
import { createDrive, stepDrive, type Drive } from './drive'
import { wrapPi } from './math'
import { createRecorder, type Refusal, type Taught } from './recording'
import { pointAt, type RouteSpec } from './route'
import type { SlowCar } from './traffic'

const LANE = -2, OVERTAKE_FROM = 45, DONE_AFTER = 7

export function createKeyboardPlayer(reactionSteps: number, deadZone: number): (d: Drive) => RawInput {
  const keys = { left: false, right: false, up: true, down: false, handbrake: false }
  let step = 0
  return d => {
    if (step++ % reactionSteps === 0) {
      const slow = nextSlowCar(d), gap = slow ? slow.s - d.place.s : Infinity
      const overtake = gap < OVERTAKE_FROM, faster = d.car.u - (slow?.speed ?? 0)
      // Far too fast to change lanes in time.
      keys.down = slow !== null && !overtake && faster > 0 && gap - 9 < faster ** 2 / 8 + faster * 0.4
      keys.up = !keys.down
      const aim = pointAt(d.route, d.place.s + 8 + 0.7 * d.car.u, slow && overtake ? -slow.lane * 0.95 : LANE)
      const expected = d.car.h - 0.25 * d.car.r
      const turn = wrapPi(Math.atan2(aim.x - d.car.x, aim.z - d.car.z) - expected)
      keys.right = turn < -deadZone
      keys.left = turn > deadZone
    }
    return keys
  }
}

/** The nearest one that is not overtaken yet. */
const nextSlowCar = (d: Drive): SlowCar | null =>
  d.traffic.filter(t => t.s > d.place.s - DONE_AFTER && t.s < d.place.s + 70).sort((a, b) => a.s - b.s)[0] ?? null

export function recordDrive(
  spec: RouteSpec, car: CarSpec, player: (d: Drive) => RawInput
): { drive: Drive; taught: Taught | Refusal } {
  const drive = createDrive(spec, car, true)
  const recorder = createRecorder()
  for (let k = 0; k < 20000 && drive.status !== 'finished'; k++) {
    recorder.before(drive)
    recorder.after(drive, stepDrive(drive, player(drive)))
  }
  return { drive, taught: recorder.finish(drive) }
}
