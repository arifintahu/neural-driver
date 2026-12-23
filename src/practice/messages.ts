// What the page and the practice worker say to each other.

import type { Setup } from '../core/practice'
import type { Recording } from '../core/recording'
import type { RouteSpec } from '../core/route'
import type { Student } from '../core/student'

export type Speed = 1 | 4 | 16 | 64
export type Start = {
  kind: 'start'
  student: Student
  /** All drives that were kept for this kind of road, the newest last. */
  drives: Recording[]
  /** The player's road. */
  own: RouteSpec
  setup: Setup
  /** True when a drive was added, so that it is copied first. */
  teach: boolean
  speed: Speed
  seed: number
}
export type ToWorker = Start | { kind: 'speed'; speed: Speed }

/** Numbers per car in a `cars` message: x, y, z, heading, pitch, roll, steering, and which attempt it is. */
export const CAR_NUMBERS = 8

/** Of each car, the nearest slow cars are sent. Numbers per slow car: x, y, z and heading, or NaN when there is none. */
export const SLOW_CARS = 3, SLOW_NUMBERS = 4

export type FromWorker =
  | { kind: 'stage'; stage: 'copying' | 'testing' | 'driving' | 'learning' }
  /** The cars on the player's road. `time` is in ms. */
  | { kind: 'cars'; time: number; cars: Float32Array; slow: Float32Array }
  | { kind: 'report'; student: Student; copied: boolean }
  | { kind: 'failed'; message: string }
