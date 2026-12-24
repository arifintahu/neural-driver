// The drift score: points for sliding sideways on the road.

import { DT, type Drive, type DriveEvent } from './drive'
import { clamp } from './math'
import { KERB } from './surface'
import type { CarState } from './vehicle'

export type Sliding = { car: Pick<CarState, 'u' | 'v'>; place: Pick<Drive['place'], 'offset'>; route: Pick<Drive['route'], 'half'> }
/** `now` is the drift that is still going on. It is not yet part of `total`. */
export type DriftScore = { now: number; total: number }

/** Degrees between where the car points and where it goes. A larger angle than the last one gives no more points. */
const SMALLEST = 12, LARGEST = 60
const SLOWEST = 6
/** Seconds that a drift must last, and that it may pause, for example while swinging to the other side. */
const SHORTEST = 0.5, PAUSE = 0.5
/** 30 degrees at 54 km/h give about 100 points a second. */
const POINTS = 0.22

export function createDrift() {
  let points = 0, lasted = 0, paused = 0, total = 0
  const now = () => lasted >= SHORTEST ? Math.round(points) : 0
  const lose = () => { points = lasted = paused = 0 }
  const keep = () => {
    total += now()
    lose()
  }
  return {
    lose,
    read: (): DriftScore => ({ now: now(), total }),
    /** After every step of the drive, with what happened in it. */
    step({ car, place, route }: Sliding, event: DriveEvent | null): void {
      if (event) return event.kind === 'finish' ? keep() : lose()
      const speed = Math.hypot(car.u, car.v), angle = Math.abs(Math.atan2(car.v, car.u)) * 180 / Math.PI
      if (speed > SLOWEST && angle > 90) return lose()
      if (speed > SLOWEST && angle >= SMALLEST && Math.abs(place.offset) <= route.half + KERB) {
        points += speed * clamp(angle, 0, LARGEST) * POINTS * DT
        lasted += DT
        paused = 0
      } else if (lasted > 0 && (paused += DT) >= PAUSE) keep()
    }
  }
}
