// What the AI reads: 35 numbers, always in the same places. See "Sensors" in the design.

import type { CarSpec } from './cars'
import type { Drive } from './drive'
import { clamp, wrapPi } from './math'
import type { Obstacle } from './obstacles'
import type { Route, Weather } from './route'
import type { SlowCar } from './traffic'

export const INPUTS = 35

export type SensorId = 'lidar' | 'camera' | 'radar' | 'close'
export type Sensors = Record<SensorId, boolean>
export const SENSOR_IDS: SensorId[] = ['lidar', 'camera', 'radar', 'close']
export const DEFAULT_SENSORS: Sensors = { lidar: true, camera: true, radar: true, close: false }

/** What each sensor sends when it sees nothing, and where in the 35 numbers. */
const NOTHING: Record<SensorId, { at: number; numbers: number[] }> = {
  lidar: { at: 0, numbers: Array(16).fill(1) },
  camera: { at: 16, numbers: [0, 0] },
  radar: { at: 18, numbers: [1, 0] },
  close: { at: 20, numbers: Array(10).fill(1) }
}
/** Speed, and four numbers about the car. */
const ALWAYS_ON = 5

/** Checks sensors that come from storage or from a file. */
export const isSensors = (x: unknown): x is Sensors =>
  SENSOR_IDS.every(id => typeof (x as Sensors | null | undefined)?.[id] === 'boolean')
export const sameSensors = (a: Sensors, b: Sensors) => SENSOR_IDS.every(id => a[id] === b[id])
export const activeNumbers = (on: Sensors) =>
  SENSOR_IDS.reduce((sum, id) => sum + (on[id] ? NOTHING[id].numbers.length : 0), ALWAYS_ON)

/** Takes away what the sensors that are off would have seen. Changes `inputs`. */
export function maskInputs(inputs: Float32Array, on: Sensors): Float32Array {
  for (const id of SENSOR_IDS) if (!on[id]) inputs.set(NOTHING[id].numbers, NOTHING[id].at)
  return inputs
}

export const BEAMS = 16
/** How far the lidar looks around, in radians. */
export const FIELD = 195 * Math.PI / 180
export const LIDAR_RANGE = 35
const CAMERA_RANGE = 50
export const RADAR_RANGE = 70, CLOSE_RANGE = 5
/** The radar looks this far to each side. */
export const RADAR_ANGLE = 10 * Math.PI / 180
export const CLOSE_RAYS = 10
/** Fixed, because saved AIs depend on them. */
const HEAVIEST = 2500, WIDEST_STEER = 1.1, TOP_SPEED = 40, SIDE_RANGE = 4

export const lidarRange = (w: Weather) => w === 'fog' ? 10 : w === 'rain' ? 25 : LIDAR_RANGE
/** Fog shortens it. Without a camera, the AI leaves the road at bends. */
export const cameraRange = (w: Weather) => w === 'fog' ? 25 : CAMERA_RANGE

/** The largest errors. Lidar's is a part of the distance. */
const CAMERA_NOISE = { road: 0.06, bend: 0.1 }, LIDAR_NOISE = 0.05

/** All four sensors, as the weather lets them see. */
export function readInputs(d: Drive): Float32Array {
  const { car, route, place, spec } = d, { weather } = route.spec
  const out = new Float32Array(INPUTS)
  lidar(d, out)

  const ahead = route.heading[Math.min(route.n - 1, place.i + Math.round(cameraRange(weather) / route.ds))]
  const noisy = weather === 'rain' || weather === 'night'
  const error = (k: number, most: number) => noisy ? most * noise(d, k) : 0
  out[16] = clamp(wrapPi(place.heading - car.h) / 0.8 + error(16, CAMERA_NOISE.road), -1, 1)
  out[17] = clamp(wrapPi(ahead - place.heading) + error(17, CAMERA_NOISE.bend), -1, 1)

  const target = radarTarget(d)
  out[18] = target ? target.distance / RADAR_RANGE : 1
  out[19] = target ? clamp((target.car.lane - place.offset) / SIDE_RANGE, -1, 1) : 0
  closeRange(d, out)

  out[30] = clamp(car.u / TOP_SPEED, -1, 1)
  out[31] = spec.mass / HEAVIEST
  // Only the track car grips more than 1.
  out[32] = Math.min(1, spec.muTarmac)
  out[33] = spec.muLoose
  out[34] = spec.maxSteer / WIDEST_STEER
  return out
}

/** From -1 to 1. Computed from the road and the step, so that a drive can be repeated exactly. */
function noise(d: Drive, k: number): number {
  let h = Math.imul(d.route.spec.seed + 1, 1597334677) ^ Math.imul(d.steps + 1, 374761393) ^ Math.imul(k + 1, 668265263)
  h = Math.imul(h ^ h >>> 13, 1274126177)
  h = Math.imul(h ^ h >>> 15, 2246822519)
  return ((h ^ h >>> 16) >>> 0) / 2147483648 - 1
}

/** The nearest slow car ahead. Radar works in any weather, and misses everything else. */
export function radarTarget({ car, place, traffic }: Drive): { car: SlowCar; distance: number } | null {
  let target: { car: SlowCar; distance: number } | null = null
  for (const t of traffic) {
    if (Math.abs(t.s - place.s) > RADAR_RANGE * 1.5) continue
    const dx = t.x - car.x, dz = t.z - car.z, distance = Math.hypot(dx, dz)
    if (distance > (target?.distance ?? RADAR_RANGE)) continue
    if (dx * Math.sin(car.h) + dz * Math.cos(car.h) > distance * Math.cos(RADAR_ANGLE)) target = { car: t, distance }
  }
  return target
}

/** Obstacles and parts of slow cars near the car. */
export const bodies = (d: Drive, range: number) =>
  [...d.obstacles.items, ...d.traffic.flatMap(t => t.parts)].filter(o => Math.abs(o.s - d.place.s) < range)

/** Distances to the nearest road edge or obstacle, from left to right. All 0 when the car is off the road. */
function lidar(d: Drive, out: Float32Array): void {
  const { car, route, place } = d, { weather } = route.spec
  if (Math.abs(place.offset) > route.half) return
  const range = lidarRange(weather), see = eyes(d, range, bodies(d, range + 3))
  for (let b = 0; b < BEAMS; b++) {
    const distance = see(beamAngle(car.h, b))
    const error = weather === 'rain' ? 1 + LIDAR_NOISE * noise(d, b) : 1
    out[b] = distance < range ? Math.min(1, distance * error / LIDAR_RANGE) : 1
  }
}

export const beamAngle = (h: number, beam: number) => h + FIELD / 2 - beam / (BEAMS - 1) * FIELD

/** Distances from the body of the car, clockwise from the nose. */
function closeRange(d: Drive, out: Float32Array): void {
  const { car, spec } = d
  const longest = Math.hypot(spec.length, spec.width) / 2 + CLOSE_RANGE
  const see = eyes(d, longest, bodies(d, longest + 3))
  for (let k = 0; k < CLOSE_RAYS; k++) {
    const { angle, body } = closeRay(car.h, spec, k)
    out[20 + k] = clamp((see(angle) - body) / CLOSE_RANGE, 0, 1)
  }
}

/** Where a ray points, and how far from the middle of the car the body ends there. */
export function closeRay(h: number, spec: CarSpec, k: number): { angle: number; body: number } {
  const a = k / CLOSE_RAYS * 2 * Math.PI
  return { angle: h - a, body: Math.min(spec.length / 2 / Math.abs(Math.cos(a)), spec.width / 2 / Math.abs(Math.sin(a))) }
}

/** Measures from the middle of the car to the nearest road edge or body in a direction, up to `range`. */
export function eyes({ car, route, place }: Drive, range: number, near: Obstacle[]): (a: number) => number {
  const { left, right } = edgesOf(route)
  const reach = Math.ceil(range / route.ds) + 1
  const from = Math.max(0, place.i - reach), to = Math.min(route.n - 1, place.i + reach)
  return a => {
    const dx = Math.sin(a), dz = Math.cos(a)
    let distance = hitLine(left, from, to, car.x, car.z, dx, dz, range)
    distance = hitLine(right, from, to, car.x, car.z, dx, dz, distance)
    for (const o of near) {
      const cx = o.x - car.x, cz = o.z - car.z, along = cx * dx + cz * dz
      const past = cx * cx + cz * cz - along * along
      if (along > 0 && past < o.r * o.r) distance = Math.min(distance, Math.max(0, along - Math.sqrt(o.r * o.r - past)))
    }
    return distance
  }
}

type Line = { x: Float64Array; z: Float64Array }
const known = new WeakMap<Route, { left: Line; right: Line }>()

function edgesOf(r: Route) {
  let edges = known.get(r)
  if (!edges) {
    const side = (offset: number): Line => ({
      x: r.x.map((x, i) => x - Math.cos(r.heading[i]) * offset),
      z: r.z.map((z, i) => z + Math.sin(r.heading[i]) * offset)
    })
    known.set(r, edges = { left: side(-r.half), right: side(r.half) })
  }
  return edges
}

/** Distance along a ray to a stretch of a line, or `limit` when it is not hit before that. */
function hitLine(
  line: Line, from: number, to: number, x: number, z: number, dx: number, dz: number, limit: number
): number {
  for (let i = from; i < to; i++) {
    const ex = line.x[i + 1] - line.x[i], ez = line.z[i + 1] - line.z[i]
    const across = dx * ez - dz * ex
    if (Math.abs(across) < 1e-9) continue
    const ax = line.x[i] - x, az = line.z[i] - z
    const along = (ax * ez - az * ex) / across, part = (ax * dz - az * dx) / across
    if (along >= 0 && along < limit && part >= 0 && part <= 1) limit = along
  }
  return limit
}
