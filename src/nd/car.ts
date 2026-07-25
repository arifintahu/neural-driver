// Car state, physics integration, and the observation vector.

import { nearest, Track } from './track'
import { ConeField } from './world'

export type Car = {
  x: number; y: number; h: number; speed: number
  idx: number
  steps: number
  prevSteer: number
  epReturn: number
  epSteps: number
  path: number[]
}

export type SensorCfg = { beams: number; fov: number; range: number }

/** Collision radius of the car body (76 x 37 world units). */
export const CAR_RADIUS = 22
/** Speed that normalises to 1.0 in the observation vector. */
export const MAX_SPEED_NORM = 520

const SPAWN_LATERAL = 0.4
const SPAWN_HEADING = 0.25
const RAY_STEP = 22
/** Bisection steps used to refine a beam's edge distance once the march has bracketed the
 *  boundary. Each step halves the bracket, so 4 steps narrow the 22-unit RAY_STEP bracket to
 *  under 1.5 units. */
const EDGE_REFINE_ITERS = 4

/** Spawns at a random centerline index with lateral and heading jitter.
 *  Random starts are the main exploration lever available without a teacher. */
export function spawnCar(t: Track, rng: () => number): Car {
  // rng() is documented to return a value in [0, 1), so Math.floor(rng() * t.N) is already
  // in [0, t.N - 1] — no modulo needed to stay in range.
  const idx = Math.floor(rng() * t.N)
  const p = t.c[idx], tg = t.tan[idx]
  const off = (rng() * 2 - 1) * SPAWN_LATERAL * t.half
  return {
    x: p.x + tg.nx * off,
    y: p.y + tg.ny * off,
    h: Math.atan2(tg.y, tg.x) + (rng() * 2 - 1) * SPAWN_HEADING,
    speed: 120,
    idx,
    steps: 0,
    prevSteer: 0,
    epReturn: 0,
    epSteps: 0,
    path: []
  }
}

function wrapPi(a: number) {
  while (a > Math.PI) a -= Math.PI * 2
  while (a < -Math.PI) a += Math.PI * 2
  return a
}

/**
 * Observation: one normalised distance per LIDAR beam, then speed, heading error and
 * upcoming curvature. Each beam reports the nearer of the track edge and the first cone,
 * so obstacles need no dedicated inputs.
 *
 * The track-edge march calls `nearest()` far more heavily than any other consumer in this
 * module — roughly 28 samples per beam times `cfg.beams` beams, so several hundred calls per
 * observation, versus a single call for `lateral`. Consecutive samples are only RAY_STEP
 * (22 units) apart, so near one of `nearest()`'s documented imprecise zones (see its doc
 * comment — ~3.7% of positions on the Kidney preset) several samples from the same beam can
 * land in that neighbourhood together, making it likely that some beam in a given observation
 * misreads: a beam can report near-zero clearance where there is none, or run through a real
 * boundary and report near-full range. This is a candidate explanation if training on Kidney
 * later shows instability — `nearest()` itself is not to be changed, its imprecision there is
 * inherent to the track shape.
 */
export function readSensors(t: Track, field: ConeField, car: Car, cfg: SensorCfg): Float32Array {
  const out = new Float32Array(cfg.beams + 3)
  const half = cfg.fov / 2
  for (let b = 0; b < cfg.beams; b++) {
    const a = car.h - half + (cfg.beams === 1 ? half : (b / (cfg.beams - 1)) * cfg.fov)
    const ca = Math.cos(a), sa = Math.sin(a)
    const offTrack = (d: number) => {
      const x = car.x + ca * d, y = car.y + sa * d
      const i = nearest(t, x, y), p = t.c[i], tg = t.tan[i]
      return Math.abs((x - p.x) * tg.nx + (y - p.y) * tg.ny) > t.half
    }
    let edge = 0
    let bracketed = false
    while (edge < cfg.range) {
      if (offTrack(edge)) { bracketed = true; break }
      edge += RAY_STEP
    }
    if (bracketed) {
      // The march above only brackets the boundary to within one RAY_STEP (22 units); without
      // this refinement the reported edge distance is biased outward by up to a full step —
      // up to ~18% of the track half-width, right where precision matters most (near a wall).
      // Bisection narrows that bracket: EDGE_REFINE_ITERS steps costs the same number of extra
      // nearest() calls per beam that hits a boundary.
      let lo = Math.max(0, edge - RAY_STEP), hi = edge
      for (let it = 0; it < EDGE_REFINE_ITERS; it++) {
        const mid = (lo + hi) / 2
        if (offTrack(mid)) hi = mid; else lo = mid
      }
      edge = (lo + hi) / 2
    }
    const limit = Math.min(cfg.range, edge)
    out[b] = Math.min(limit, field.raycast(car.x, car.y, ca, sa, limit)) / cfg.range
  }
  const i = nearest(t, car.x, car.y), tg = t.tan[i]
  const he = wrapPi(Math.atan2(tg.y, tg.x) - car.h)
  const j = (i + 34) % t.N, tg2 = t.tan[j]
  const cv = wrapPi(Math.atan2(tg2.y, tg2.x) - Math.atan2(tg.y, tg.x))
  out[cfg.beams] = Math.min(1, car.speed / MAX_SPEED_NORM)
  out[cfg.beams + 1] = Math.max(-1, Math.min(1, he / 0.8))
  out[cfg.beams + 2] = Math.max(-1, Math.min(1, cv * 2.4))
  return out
}

/** Integrates one physics tick. `pedal > 0` is throttle, `pedal < 0` is brake. */
export function stepCar(car: Car, steer: number, pedal: number, dt: number) {
  const throttle = Math.max(0, pedal)
  const brake = Math.max(0, -pedal)
  car.h += steer * 1.9 * dt * Math.max(0.18, Math.min(1, car.speed / 140))
  car.speed += (900 * throttle - 1600 * brake - 1.72 * car.speed) * dt
  if (car.speed < 0) car.speed = 0
  car.x += Math.cos(car.h) * car.speed * dt
  car.y += Math.sin(car.h) * car.speed * dt
  car.steps++
  car.epSteps++
  car.prevSteer = steer
  if (car.steps % 4 === 0) {
    car.path.push(car.x, car.y)
    if (car.path.length > 2400) car.path.splice(0, 400)
  }
}
