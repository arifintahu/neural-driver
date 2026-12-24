// Turns the positions that practice sends 30 times a second into smooth movement, and picks the car to follow.

import { lerp, wrapPi } from '../core/math'
import { createCar, type CarState } from '../core/vehicle'
import { CAR_NUMBERS, SLOW_CARS, SLOW_NUMBERS } from '../practice/messages'
import type { Spot } from '../view/shapes'

/** At the highest speed a slow car moves about 30 m between two messages. */
const SAME_CAR = 60

type Shown = { car: CarState; attempt: number; slow: Spot[] }
export type PracticeMotion = {
  /** `time` is the worker's clock and `now` the page's, both in ms. */
  add(m: { cars: Float32Array; slow: Float32Array; time: number }, now: number): void
  /** `jumped` is true once, when another car is followed. `slow` are the slow cars around the followed car. */
  at(now: number): { cars: CarState[]; follow: number; jumped: boolean; slow: Spot[] } | null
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

  function readSlow(numbers: Float32Array, i: number): Spot[] {
    return Array.from({ length: SLOW_CARS }, (_, k) => {
      const [x, y, z, heading] = numbers.subarray((i * SLOW_CARS + k) * SLOW_NUMBERS)
      return { x, y, z, heading }
    }).filter(spot => !Number.isNaN(spot.x))
  }

  /** Slow cars come without a name, so each one is matched with the nearest one before it. */
  function slowAt(t: number): Spot[] {
    const now = to[follow], before = from[follow]
    if (before?.attempt !== now.attempt) return now.slow
    return now.slow.map(spot => {
      const away = (b: Spot) => Math.hypot(b.x - spot.x, b.z - spot.z)
      const was = [...before.slow].sort((a, b) => away(a) - away(b))[0]
      if (!was || away(was) > SAME_CAR) return spot
      return {
        x: lerp(was.x, spot.x, t), y: lerp(was.y, spot.y, t), z: lerp(was.z, spot.z, t),
        heading: was.heading + wrapPi(spot.heading - was.heading) * t
      }
    })
  }

  return {
    add({ cars: numbers, slow, time }, now) {
      from = to
      to = Array.from({ length: numbers.length / CAR_NUMBERS }, (_, i) => {
        const [x, y, z, heading, pitch, roll, steer, attempt] = numbers.subarray(i * CAR_NUMBERS)
        return { car: Object.assign(createCar({ x, y, z, heading }), { pitch, roll, steer }), attempt, slow: readSlow(slow, i) }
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
      const result = { cars, follow, jumped, slow: slowAt(t) }
      jumped = false
      return result
    }
  }
}
