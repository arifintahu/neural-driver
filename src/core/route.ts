// The generated road: a centreline with heights, and conversion between world and road positions.
//
// Axes: y is up, heading h points along (sin h, cos h) in (x, z), right is (-cos h, sin h).

import { clamp, lerp, rng } from './math'

export type RouteSpec = {
  type: 'coast'
  seed: number
  weather: 'clear'
  obstacles: 'none' | 'some' | 'lots'
}

export type Route = {
  spec: RouteSpec
  /** Number of stations, `ds` metres apart. */
  n: number
  ds: number
  length: number
  /** Half the road width. */
  half: number
  x: Float64Array
  y: Float64Array
  z: Float64Array
  heading: Float64Array
  startS: number
  finishS: number
}

/** A position relative to the road: distance along it, and offset with right positive. */
export type Place = { i: number; s: number; offset: number; y: number; heading: number; slope: number }

const LENGTH = 5000
const DS = 2
const N = LENGTH / DS + 1
const STRAIGHT_START = 150
const MIN_SEPARATION = 60
/** Sections closer than this along the road are neighbours, not separate sections. */
const SEPARATE_AFTER = 300
const MAX_ATTEMPTS = 50

export function buildRoute(spec: RouteSpec): Route {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const route = attemptRoute(spec, attempt)
    if (separation(route) >= MIN_SEPARATION) return route
  }
  throw new Error(`No valid road for seed ${spec.seed} after ${MAX_ATTEMPTS} attempts`)
}

function attemptRoute(spec: RouteSpec, attempt: number): Route {
  const r = rng(spec.seed * 31 + attempt * 7919)
  const headings: number[] = []
  const push = (count: number, at: (t: number) => number) => {
    for (let k = 1; k <= count && headings.length < N; k++) headings.push(at(k / count))
  }

  let side = r() < 0.5 ? -1 : 1
  let current = 0
  push(STRAIGHT_START / DS, () => 0)
  while (headings.length < N) {
    const target = side * (0.25 + r())
    side = -side
    const turn = target - current, from = current
    const radius = 50 + r() * r() * 200
    // Smoothstep is steepest at 1.5x its mean slope, so this length makes `radius` the tightest point.
    const bend = 1.5 * Math.abs(turn) * radius
    push(Math.max(8, Math.round(bend / DS)), t => from + turn * t * t * (3 - 2 * t))
    current = target
    push(Math.round((30 + r() * 170) / DS), () => target)
  }

  const x = new Float64Array(N), y = new Float64Array(N), z = new Float64Array(N)
  const p0 = r() * Math.PI * 2, p1 = r() * Math.PI * 2
  for (let i = 0; i < N; i++) {
    const s = i * DS
    y[i] = 16 + 7 * Math.sin(s / 170 + p0) + 3 * Math.sin(s / 67 + p1)
    if (i > 0) {
      x[i] = x[i - 1] + Math.sin(headings[i]) * DS
      z[i] = z[i - 1] + Math.cos(headings[i]) * DS
    }
  }
  return {
    spec, n: N, ds: DS, length: LENGTH, half: 4, x, y, z,
    heading: Float64Array.from(headings), startS: 20, finishS: LENGTH - 80
  }
}

function separation(r: Route): number {
  let best = Infinity
  for (let i = 0; i < r.n; i += 5) for (let j = i + SEPARATE_AFTER / DS + 1; j < r.n; j += 5) {
    best = Math.min(best, Math.hypot(r.x[i] - r.x[j], r.z[i] - r.z[j]))
  }
  return best
}

/** Everything about the road at distance `s`, interpolated between stations. */
function sample(r: Route, s: number) {
  const f = clamp(s / r.ds, 0, r.n - 1), i = Math.min(r.n - 2, Math.floor(f)), t = f - i
  return {
    x: lerp(r.x[i], r.x[i + 1], t),
    y: lerp(r.y[i], r.y[i + 1], t),
    z: lerp(r.z[i], r.z[i + 1], t),
    heading: lerp(r.heading[i], r.heading[i + 1], t),
    slope: (r.y[i + 1] - r.y[i]) / r.ds
  }
}

export function pointAt(r: Route, s: number, offset: number): { x: number; y: number; z: number; heading: number } {
  const p = sample(r, s)
  return { x: p.x - Math.cos(p.heading) * offset, y: p.y, z: p.z + Math.sin(p.heading) * offset, heading: p.heading }
}

/** Finds a world position on the road. With a `hint` (the last known station) it only looks nearby,
 *  so it cannot snap to a different part of the road. Pass -1 to search the whole road. */
export function locate(r: Route, x: number, z: number, hint: number): Place {
  const from = hint < 0 ? 0 : Math.max(0, hint - 10)
  const to = hint < 0 ? r.n - 1 : Math.min(r.n - 1, hint + 20)
  let best = from, bd = Infinity
  for (let i = from; i <= to; i++) {
    const d = (r.x[i] - x) ** 2 + (r.z[i] - z) ** 2
    if (d < bd) { bd = d; best = i }
  }
  // At most one station of travel: beyond the ends or outside the search window, stay put.
  const along = (x - r.x[best]) * Math.sin(r.heading[best]) + (z - r.z[best]) * Math.cos(r.heading[best])
  const s = clamp(best * r.ds + clamp(along, -r.ds, r.ds), 0, r.length)
  const p = sample(r, s)
  const offset = -(x - p.x) * Math.cos(p.heading) + (z - p.z) * Math.sin(p.heading)
  return { i: best, s, offset, y: p.y, heading: p.heading, slope: p.slope }
}
