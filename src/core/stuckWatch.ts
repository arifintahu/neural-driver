// Notices a car that gets nowhere: 5 seconds without 1 m of progress.

import { DT, type Drive } from './drive'

const LIMIT = 5 / DT

/** `step` is called after every step of the drive, and is true when the car is stuck. */
export function createStuckWatch(): { step(d: Drive): boolean } {
  let furthest = -Infinity, since = 0, setbacks = 0
  return {
    step(d) {
      if (d.status !== 'driving') return false
      if (d.events.length !== setbacks || d.place.s > furthest + 1) {
        setbacks = d.events.length
        furthest = d.place.s
        since = 0
        return false
      }
      if (++since < LIMIT) return false
      since = 0
      return true
    }
  }
}
