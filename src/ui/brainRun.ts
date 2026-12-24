import { carById } from '../core/cars'
import { createDrive, driveOn, stepDrive, type Drive } from '../core/drive'
import { setbacks } from '../core/exam'
import { createLayers, toInput } from '../core/pilot'
import { maskInputs, readInputs } from '../core/sensors'
import type { Student } from '../core/student'
import { createStuckWatch } from '../core/stuckWatch'
import type { Choice } from '../game/choice'
import { brightness } from './brainModel'

/** A test road, so it never practised on it. */
const ROAD = 7001
const MOST_SETBACKS = 3

export type Seen = { inputs: number[]; layers: Float32Array[] }

/** The player's AI on a road of its own, starting again at the end, when it is stuck, or when it keeps crashing. */
export function createRun(student: Student, { car, sensors }: Choice) {
  const { weather, obstacles } = student.setup ?? { weather: 'clear', obstacles: 'some' }
  const road = createDrive({ type: student.route, seed: ROAD, weather, obstacles }, carById(car), false)
  const layers = createLayers(student.best)
  let d: Drive = road, stuck = createStuckWatch(), seen: Seen
  const look = () => {
    const inputs = maskInputs(readInputs(d), sensors)
    seen = { inputs: brightness(inputs), layers: layers(inputs) }
  }
  look()
  return {
    drive: () => d,
    seen: () => seen,
    step() {
      const [steer, pedal] = seen.layers[2]
      stepDrive(d, toInput(steer, pedal, d.car.u))
      if (stuck.step(d) || d.status === 'finished' || setbacks(d) >= MOST_SETBACKS) {
        d = driveOn(road, road.spec, false)
        stuck = createStuckWatch()
      }
      look()
    }
  }
}
