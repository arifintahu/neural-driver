// Car physics: a two-axle model with a grip limit on each axle, so the car understeers and slides.
// Steer, side speed and yaw rate are all positive to the right.

import type { CarSpec } from './cars'
import { clamp } from './math'

export const G = 9.81

/** Steer is -1..1, the rest 0..1. */
export type Input = { steer: number; throttle: number; brake: number; handbrake: number }

export type CarState = {
  x: number
  y: number
  z: number
  h: number
  /** Forward and sideways speed. */
  u: number
  v: number
  /** Yaw rate. */
  r: number
  /** Positive is nose up. */
  pitch: number
  /** Positive is leaning right. */
  roll: number
  /** Front wheel angle, in radians. */
  steer: number
  /** How long the brake has been held at a standstill. */
  brakeHeld: number
  reversing: boolean
  /** How long the car has been past its tipping point. */
  tip: number
}

export type Env = { mu: number; loose: boolean; slope: number }

const REVERSE_AFTER = 0.3
const REVERSE_LIMIT = 10 / 3.6
const STANDSTILL = 0.3
const SUBSTEPS = 2
/** On loose ground drive and brakes use at most this share of the grip, so that some is left for steering. */
const TRACTION_CONTROL = 0.7

export function createCar(at: { x: number; y: number; z: number; heading: number }): CarState {
  return {
    x: at.x, y: at.y, z: at.z, h: at.heading,
    u: 0, v: 0, r: 0, pitch: 0, roll: 0, steer: 0, brakeHeld: 0, reversing: false, tip: 0
  }
}

export function stepCar(car: CarState, spec: CarSpec, input: Input, env: Env, dt: number): void {
  if (input.throttle > 0.05) {
    car.reversing = false
    car.brakeHeld = 0
  } else if (input.brake > 0.5 && Math.abs(car.u) < STANDSTILL) {
    car.brakeHeld += dt
    if (car.brakeHeld >= REVERSE_AFTER) car.reversing = true
  } else if (input.brake <= 0.5 && Math.abs(car.u) < 0.1) {
    car.reversing = false
    car.brakeHeld = 0
  }

  let { throttle, brake } = input
  if (car.reversing) {
    throttle = car.u > -REVERSE_LIMIT ? -0.5 * brake : 0
    brake = input.brake > 0 ? 0 : 0.3
  }
  car.steer = input.steer * spec.maxSteer
  const sideSpeed = car.v
  for (let k = 0; k < SUBSTEPS; k++) integrate(car, spec, throttle, brake, input.handbrake, env, dt / SUBSTEPS)
  if (car.reversing) car.u = Math.max(car.u, -REVERSE_LIMIT)

  // While sliding, part of the turning is only the side speed changing, so u * r alone is too much.
  // The tyres can never push harder than their grip.
  const sideways = Math.min(Math.abs((car.v - sideSpeed) / dt + car.u * car.r), env.mu * G)
  const lean = Math.atan(sideways / G) + Math.abs(car.roll)
  car.tip = lean > spec.tipLimit ? car.tip + dt : 0
}

function integrate(
  car: CarState, spec: CarSpec, throttle: number, brake: number, handbrake: number, env: Env, dt: number
): void {
  const { toFront, toRear, mass } = spec, wheelbase = toFront + toRear
  const { u, v, r, steer } = car
  const maxFront = env.mu * mass * G * toRear / wheelbase
  const maxRear = env.mu * mass * G * toFront / wheelbase

  const drive = throttle * Math.min(spec.engineForce, spec.power / Math.max(Math.abs(u), 1))
  const braking = brake * spec.brakeForce * Math.sign(u)
  const share = env.loose ? TRACTION_CONTROL : 1
  const fxFront = clamp(drive * 0.5 - braking * 0.6, -maxFront * share, maxFront * share)
  const pedals = drive * 0.5 - braking * 0.4, locked = handbrake * 0.9 * maxRear * Math.sign(u)
  const fxRear = clamp((env.loose ? clamp(pedals, -maxRear * share, maxRear * share) : pedals) - locked, -maxRear, maxRear)

  // Each tyre has one grip budget: what drive and brakes use is not available for cornering.
  const sideFront = Math.sqrt(Math.max(0.05, 1 - (fxFront / maxFront) ** 2)) * maxFront
  const sideRear = Math.sqrt(Math.max(0.05, 1 - (fxRear / maxRear) ** 2)) * maxRear
  const speed = Math.max(Math.abs(u), 0.1)
  const slipFront = Math.atan2(v + toFront * r, speed) - steer
  const slipRear = Math.atan2(v - toRear * r, speed)
  const fyFront = -sideFront * Math.tanh(spec.gripFront * slipFront / sideFront)
  const fyRear = -sideRear * Math.tanh(spec.gripRear * slipRear / sideRear)

  const rolling = spec.rolling * (env.loose ? 4 : 1) * Math.sign(u)
  const force = fxFront + fxRear - spec.drag * u * Math.abs(u) - rolling - fyFront * Math.sin(steer)
  let nu = u + (force / mass - G * env.slope + v * r) * dt
  // Without drive, friction stops the car and then holds it. It never pushes it the other way.
  if (throttle === 0 && (nu * u < 0 || Math.abs(nu) < (brake > 0 ? 0.05 : STANDSTILL))) nu = 0

  let nv = v + ((fyFront * Math.cos(steer) + fyRear) / mass - u * r) * dt
  let nr = r + (toFront * fyFront * Math.cos(steer) - toRear * fyRear) / spec.yawInertia * dt
  // Slip angles are meaningless near standstill, so blend to pure steering geometry below 5 m/s.
  const w = clamp((Math.abs(nu) - 2) / 3, 0, 1)
  const geometric = nu * Math.tan(steer) / wheelbase
  nr = nr * w + geometric * (1 - w)
  nv = nv * w + geometric * toRear * (1 - w)

  car.u = nu
  car.v = nv
  car.r = nr
  car.h -= nr * dt
  const sin = Math.sin(car.h), cos = Math.cos(car.h)
  car.x += (sin * nu - cos * nv) * dt
  car.z += (cos * nu + sin * nv) * dt
}

/** Sets height, pitch and roll from the ground under the wheels. */
export function followGround(car: CarState, spec: CarSpec, height: (x: number, z: number) => number): void {
  const sin = Math.sin(car.h), cos = Math.cos(car.h), side = spec.width / 2
  const front = height(car.x + sin * spec.toFront, car.z + cos * spec.toFront)
  const rear = height(car.x - sin * spec.toRear, car.z - cos * spec.toRear)
  const right = height(car.x - cos * side, car.z + sin * side)
  const left = height(car.x + cos * side, car.z - sin * side)
  car.y = (left + right) / 2
  car.pitch = Math.atan2(front - rear, spec.toFront + spec.toRear)
  car.roll = Math.atan2(left - right, spec.width)
}
