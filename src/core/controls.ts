// Turns key presses into gradual driving input, and helps keep the car on the road.

import type { CarSpec } from './cars'
import { clamp } from './math'
import type { Place, Route } from './route'
import { roadGrip } from './surface'
import { G, type CarState, type Input } from './vehicle'

export type RawInput = {
  left: boolean; right: boolean; up: boolean; down: boolean; handbrake: boolean
  /** From a gamepad, and only there when something is moved. Steering is -1 to 1, the pedals are 0 to 1. */
  stick?: { steer: number; throttle: number; brake: number }
}

const approach = (from: number, to: number, step: number) =>
  Math.abs(to - from) <= step + 1e-9 ? to : from + Math.sign(to - from) * step

export function smoothInput(prev: Input, raw: RawInput, dt: number): Input {
  const steer = clamp(Number(raw.right) - Number(raw.left) + (raw.stick?.steer ?? 0), -1, 1)
  const pedal = (from: number, on: boolean, pressed = 0) => {
    const to = Math.max(Number(on), pressed)
    return approach(from, to, (to >= from ? 5 : 8) * dt)
  }
  return {
    steer: approach(prev.steer, steer, (steer === 0 ? 4 : 2.5) * dt),
    throttle: pedal(prev.throttle, raw.up, raw.stick?.throttle),
    brake: pedal(prev.brake, raw.down, raw.stick?.brake),
    handbrake: raw.handbrake ? 1 : 0
  }
}

/** The highest speed from which the car can still slow down for every bend in the next `ahead` metres. */
export function safeSpeed(route: Route, s: number, cornering: number, braking: number, ahead = 180): number {
  const first = clamp(Math.floor(s / route.ds), 0, route.n - 2)
  const last = Math.min(route.n - 2, first + Math.ceil(ahead / route.ds))
  let safe = Infinity
  for (let i = first; i <= last; i++) {
    const bend = Math.abs(route.heading[i + 1] - route.heading[i]) / route.ds
    if (bend > 1e-4) safe = Math.min(safe, Math.sqrt(cornering / bend + 2 * braking * (i - first) * route.ds))
  }
  return safe
}

/** Bend speed with help, in g, and braking, for each unit of grip. Low enough that tapping the keys keeps the car on the road. */
const HELP_CORNERING = 0.4 / 0.95, HELP_BRAKING = 5 / 0.95

export function applyHelp(
  input: Input, car: CarState, spec: CarSpec, route: Route, place: Place, mu: number
): Input {
  if (input.handbrake > 0 || car.reversing || car.u < 1) return input
  const wheelbase = spec.toFront + spec.toRear

  const limit = Math.min(1, (Math.atan(wheelbase * 0.9 * mu * G / (car.u * car.u)) + 0.04) / spec.maxSteer)
  // Scaled, not cut off: a cut-off wheel would not react for a moment after the key is let go.
  let steer = input.steer * limit
  const slide = Math.atan2(car.v - spec.toRear * car.r, car.u)
  if (car.u > 5 && Math.abs(slide) > 0.08) {
    steer = clamp(steer + 0.6 * (slide - Math.sign(slide) * 0.08) / spec.maxSteer, -1, 1)
  }

  // Without ice, or help would brake on it.
  const grip = roadGrip(route, spec)
  const excess = car.u - safeSpeed(route, place.s, HELP_CORNERING * grip * G, HELP_BRAKING * grip)
  const brake = clamp(excess * 0.2, 0, 0.5)
  return {
    ...input, steer,
    brake: Math.max(input.brake, brake),
    throttle: brake > 0 ? input.throttle * (1 - 2 * brake) : input.throttle
  }
}
