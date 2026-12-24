// The work of the practice worker, in short pieces and without the worker itself, so that it can be tested.

import { DT, type Drive } from '../core/drive'
import { rng } from '../core/math'
import { OWN_CARS } from '../core/practice'
import { hasTried } from '../core/student'
import type { SlowCar } from '../core/traffic'
import { createTraining } from '../core/training'
import { CAR_NUMBERS, SLOW_CARS, SLOW_NUMBERS, type FromWorker, type Speed, type Start } from './messages'

const PIECE = 10
const LONGEST_COPY = 10_000
const BETWEEN_CARS = 1000 / 30
/** Driving that is further behind than this is dropped. */
const MOST_BEHIND = 500

type Stage = Extract<FromWorker, { kind: 'stage' }>['stage']

export function createSession(start: Start, post: (m: FromWorker) => void, now: () => number) {
  let speed = start.speed, stage: Stage | null = null
  let copied = !start.teach, carsSentAt = -Infinity
  /** Clock time that driving has caught up with. */
  let drivenTo = 0

  function enter(next: Stage) {
    if (next === stage) return
    stage = next
    post({ kind: 'stage', stage })
    if (next === 'driving') drivenTo = now()
  }

  enter(start.teach ? 'copying' : 'testing')
  const training = createTraining(start.student, start.drives, start.own, start.setup, rng(start.seed))
  // It was tested again just now, because the old result was for another car or weather.
  if (start.student.bestExam && !hasTried(start.student, start.setup)) post({ kind: 'report', student: training.student(), copied: false })

  const shown: { d: Drive | null; attempt: number }[] = Array.from({ length: OWN_CARS }, () => ({ d: null, attempt: 0 }))
  function sendCars() {
    if (now() - carsSentAt < BETWEEN_CARS) return
    carsSentAt = now()
    const cars = new Float32Array(OWN_CARS * CAR_NUMBERS)
    const slow = new Float32Array(OWN_CARS * SLOW_CARS * SLOW_NUMBERS).fill(NaN)
    training.cars().slice(0, OWN_CARS).forEach((d, i) => {
      if (shown[i].d !== d) shown[i] = { d, attempt: shown[i].attempt + 1 }
      const { x, y, z, h, pitch, roll, steer } = d.car
      cars.set([x, y, z, h, pitch, roll, steer, shown[i].attempt], i * CAR_NUMBERS)
      const away = (car: SlowCar) => Math.abs(car.s - d.place.s)
      const nearest = [...d.traffic].sort((a, b) => away(a) - away(b)).slice(0, SLOW_CARS)
      nearest.forEach((car, k) => slow.set([car.x, car.y, car.z, car.heading], (i * SLOW_CARS + k) * SLOW_NUMBERS))
    })
    post({ kind: 'cars', time: carsSentAt, cars, slow })
  }

  return {
    setSpeed(s: Speed) { speed = s },

    /** Works for about 10 ms, or longer for copying and tests. Returns how many ms to wait before the next call. */
    work(): number {
      const from = now()
      if (!copied) {
        training.copy(() => now() - from >= LONGEST_COPY)
        enter('testing')
        copied = true
        post({ kind: 'report', student: training.endCopy(), copied: true })
        return 0
      }
      if (training.lessonIsOver()) {
        enter('testing')
        post({ kind: 'report', student: training.endLesson(), copied: false })
        return 0
      }
      if (stage === 'learning') {
        do if (training.learn()) {
          if (!training.lessonIsOver()) enter('driving')
          return 0
        } while (now() - from < PIECE)
        return 0
      }

      enter('driving')
      const step = DT * 1000 / speed
      drivenTo = Math.max(drivenTo, from - MOST_BEHIND)
      while (drivenTo + step <= from) {
        drivenTo += step
        if (training.step()) {
          enter('learning')
          return 0
        }
        if (now() - from >= PIECE) break
      }
      sendCars()
      return Math.max(0, drivenTo + step - now())
    }
  }
}
