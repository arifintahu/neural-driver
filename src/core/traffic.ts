// Slow cars in both lanes. They only watch for what is in their way, so every drive has its own.

import type { CarSpec } from './cars'
import { clamp, rng } from './math'
import type { Obstacle } from './obstacles'
import { pointAt, type Place, type Route, type RouteType } from './route'
import type { CarState } from './vehicle'

export type SlowCar = {
  /** Offset of its lane. */
  lane: number
  /** Where it is. On a circuit, in the lap that brings it nearest to the player's car. */
  s: number
  x: number
  y: number
  z: number
  heading: number
  /** Right now, in m/s. */
  speed: number
  /** Its body, as three circles. Their x, y and z are only right near the player's car. */
  parts: Obstacle[]
}

const FIRST = 130, SPACING = 150, MORE_SPACING = 200
/** Around the place where a drive starts. */
const CLEAR_BEHIND = 25, CLEAR_AHEAD = 45
const CLEAR_END = 50, CLEAR_LAP_END = 60
const LEAVES_BEFORE_END = 10
/** Between the middles of two cars that stand in a queue. */
const QUEUE_GAP = 8
/** Further than any sensor looks for the body. */
const NEAR = 60
/** How far apart two cars side by side have to be, from middle to middle. */
const SIDE_GAP = 2
const PART_R = 0.95, PARTS = [-1.4, 0, 1.4]

export const slowSpeed = (type: RouteType) => type === 'snow' ? 10 : 14

/** `from` is where the drive starts. `shift` moves all cars along the road, so that practice meets them elsewhere. */
export function createTraffic(route: Route, from: number, shift: number): SlowCar[] {
  if (route.spec.obstacles !== 'traffic') return []
  const r = rng(route.spec.seed * 53 + 29), cars: SlowCar[] = []
  const end = route.lap ? route.lap - CLEAR_LAP_END : route.length - CLEAR_END
  for (let s = FIRST + shift; s < end; s += SPACING + r() * MORE_SPACING) {
    const lane = (r() < 0.5 ? 1 : -1) * route.half / 2, at = nearestLap(route, s, from)
    if (at > from - CLEAR_BEHIND && at < from + CLEAR_AHEAD) continue
    const parts = PARTS.map((): Obstacle =>
      ({ kind: 'car', x: 0, y: 0, z: 0, r: PART_R, s: 0, offset: lane, heading: 0, group: -1 }))
    const car = { lane, s: at, x: 0, y: 0, z: 0, heading: 0, speed: slowSpeed(route.spec.type), parts }
    place(car, route, from)
    cars.push(car)
  }
  return cars
}

/** `me`, `at` and `spec` are the player's car. */
export function moveTraffic(cars: SlowCar[], route: Route, me: CarState, at: Place, spec: CarSpec, dt: number): void {
  const full = slowSpeed(route.spec.type), turned = me.h - at.heading
  // A car that stands across the road takes up more of it.
  const half = (Math.abs(Math.sin(turned)) * spec.length + Math.abs(Math.cos(turned)) * spec.width) / 2
  const mySideGap = Math.max(SIDE_GAP, half + PART_R + 0.2), mySpeed = Math.max(0, me.u * Math.cos(turned))
  for (const car of cars) {
    car.speed = full
    const waitFor = (s: number, offset: number, speed: number, sideGap: number) => {
      const gap = nearestLap(route, s, car.s) - car.s
      if (gap > 0 && Math.abs(offset - car.lane) < sideGap) car.speed = Math.min(car.speed, Math.max(0, speed + gap - QUEUE_GAP))
    }
    waitFor(at.s, at.offset, mySpeed, mySideGap)
    for (const other of cars) if (other !== car) waitFor(other.s, other.lane, other.speed, SIDE_GAP)
  }
  for (let k = cars.length - 1; k >= 0; k--) {
    const car = cars[k]
    car.s = nearestLap(route, car.s + car.speed * dt, at.s)
    if (!route.lap && car.s > route.length - LEAVES_BEFORE_END) cars.splice(k, 1)
    else place(car, route, at.s)
  }
}

const nearestLap = ({ lap }: Route, s: number, to: number) => lap ? s + lap * Math.round((to - s) / lap) : s

/** The parts are only needed near the player's car, and this runs in every step. */
function place(car: SlowCar, route: Route, mine: number): void {
  // Every lap runs over the same ground, also before the start and after the finish.
  const at = (s: number) => pointAt(route, route.lap ? (s + route.lap) % route.lap : clamp(s, 0, route.length), car.lane)
  Object.assign(car, at(car.s))
  const near = Math.abs(car.s - mine) < NEAR
  car.parts.forEach((part, k) => {
    part.s = car.s + PARTS[k]
    if (near) Object.assign(part, at(part.s))
  })
}
