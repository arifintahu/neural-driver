// What the AI reads: 35 numbers, always in the same places. See "Sensors" in the design.

import type { Drive } from './drive'
import { clamp, wrapPi } from './math'
import type { Route } from './route'

export const INPUTS = 35

const BEAMS = 16
const FIELD = 195 * Math.PI / 180
const LIDAR_RANGE = 35
const CAMERA_RANGE = 50
/** Fixed, because saved AIs depend on them. */
const HEAVIEST = 2500, WIDEST_STEER = 1.1, TOP_SPEED = 40

export function readInputs(d: Drive): Float32Array {
  const { car, route, place, spec } = d
  const out = new Float32Array(INPUTS)
  lidar(d, out)

  const ahead = route.heading[Math.min(route.n - 1, place.i + CAMERA_RANGE / route.ds)]
  out[16] = clamp(wrapPi(place.heading - car.h) / 0.8, -1, 1)
  out[17] = clamp(wrapPi(ahead - place.heading), -1, 1)
  // Radar and close range see nothing yet.
  out[18] = 1
  out.fill(1, 20, 30)

  out[30] = clamp(car.u / TOP_SPEED, -1, 1)
  out[31] = spec.mass / HEAVIEST
  // Only the track car grips more than 1.
  out[32] = Math.min(1, spec.muTarmac)
  out[33] = spec.muLoose
  out[34] = spec.maxSteer / WIDEST_STEER
  return out
}

/** Distances to the nearest road edge or obstacle, from left to right. All 0 when the car is off the road. */
function lidar(d: Drive, out: Float32Array): void {
  const { car, route, place } = d
  if (Math.abs(place.offset) > route.half) return
  const { left, right } = edgesOf(route)
  const reach = Math.ceil(LIDAR_RANGE / route.ds) + 1
  const from = Math.max(0, place.i - reach), to = Math.min(route.n - 1, place.i + reach)
  const near = d.obstacles.items.filter(o => Math.abs(o.s - place.s) < LIDAR_RANGE + 3)

  for (let b = 0; b < BEAMS; b++) {
    const a = car.h + FIELD / 2 - b / (BEAMS - 1) * FIELD
    const dx = Math.sin(a), dz = Math.cos(a)
    let distance = hitLine(left, from, to, car.x, car.z, dx, dz, LIDAR_RANGE)
    distance = hitLine(right, from, to, car.x, car.z, dx, dz, distance)
    for (const o of near) {
      const cx = o.x - car.x, cz = o.z - car.z, along = cx * dx + cz * dz
      const past = cx * cx + cz * cz - along * along
      if (along > 0 && past < o.r * o.r) distance = Math.min(distance, Math.max(0, along - Math.sqrt(o.r * o.r - past)))
    }
    out[b] = distance / LIDAR_RANGE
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
