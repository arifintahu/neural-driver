// Turns the positions that practice sends 30 times a second into smooth movement, and picks the car to follow.

import { lerp, wrapPi } from '../core/math'
import { createCar, type CarState } from '../core/vehicle'
import { CAR_NUMBERS } from '../practice/messages'

type Shown = { car: CarState; attempt: number }
export type PracticeMotion = {
  /** `time` is the worker's clock and `now` the page's, both in ms. */
  add(cars: Float32Array, time: number, now: number): void
  /** `jumped` is true once, when another car is followed. */
  at(now: number): { cars: CarState[]; follow: number; jumped: boolean } | null
}

export function createPracticeMotion(along: (x: number, z: number) => number): PracticeMotion {
  let from: Shown[] = [], to: Shown[] = []
  let arrived = 0, sentAt = 0, gap = 1
  let follow = -1, attempt = 0, jumped = false

  function chooseCar() {
    if (follow >= 0 && to[follow].attempt === attempt) return
    const places = to.map(({ car }) => along(car.x, car.z))
    follow = places.indexOf(Math.max(...places))
    attempt = to[follow].attempt
    jumped = true
  }

  return {
    add(numbers, time, now) {
      from = to
      to = Array.from({ length: numbers.length / CAR_NUMBERS }, (_, i) => {
        const [x, y, z, heading, pitch, roll, steer, attempt] = numbers.subarray(i * CAR_NUMBERS)
        return { car: Object.assign(createCar({ x, y, z, heading }), { pitch, roll, steer }), attempt }
      })
      gap = Math.max(1, time - sentAt)
      sentAt = time
      arrived = now
      chooseCar()
    },
    at(now) {
      if (!to.length) return null
      const t = Math.min(1, (now - arrived) / gap)
      const cars = to.map(({ car, attempt }, i) => {
        const before = from[i]
        if (!before || before.attempt !== attempt) return car
        const mid = { ...car }
        for (const k of ['x', 'y', 'z', 'pitch', 'roll', 'steer'] as const) mid[k] = lerp(before.car[k], car[k], t)
        mid.h = before.car.h + wrapPi(car.h - before.car.h) * t
        mid.u = t < 1 ? Math.hypot(car.x - before.car.x, car.z - before.car.z) / gap * 1000 : 0
        return mid
      })
      const result = { cars, follow, jumped }
      jumped = false
      return result
    }
  }
}
