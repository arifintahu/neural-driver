// The generated road: a centreline with heights, and conversion between world and road positions.
//
// Axes: y is up, heading h points along (sin h, cos h) in (x, z), right is (-cos h, sin h).

import { buildCircuit } from './circuit'
import { clamp, lerp } from './math'
import { buildOpenRoad } from './openRoad'

export type RouteType = 'coast' | 'circuit' | 'forest' | 'snow'
export type Weather = 'clear' | 'rain' | 'fog' | 'night'
export const ROUTE_TYPES: RouteType[] = ['coast', 'circuit', 'forest', 'snow']

export const WEATHERS: Weather[] = ['clear', 'rain', 'fog', 'night']

export type RouteSpec = {
  type: RouteType
  seed: number
  weather: Weather
  /** 'traffic' is slow cars, without anything else on the road. */
  obstacles: 'none' | 'some' | 'lots' | 'traffic'
}

/** Slow cars need more room than the forest has. */
export const hasTraffic = (type: RouteType) => type !== 'forest'

/** Checks a road that comes from storage or from a file. */
export const isRouteSpec = (x: RouteSpec | null | undefined): boolean =>
  ROUTE_TYPES.includes(x?.type!) && WEATHERS.includes(x!.weather)
    && ['none', 'some', 'lots', ...hasTraffic(x!.type) ? ['traffic'] : []].includes(x!.obstacles)
    && Number.isFinite(x!.seed)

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
  /** Metres a lap. A circuit is one long road that runs over the same ground on every lap. Null for an open road. */
  lap: number | null
  /** Where the road is icy. */
  ice: [from: number, to: number][]
}

/** A position relative to the road: distance along it, and offset with right positive. */
export type Place = { i: number; s: number; offset: number; y: number; heading: number; slope: number }

export const buildRoute = (spec: RouteSpec): Route =>
  spec.type === 'circuit' ? buildCircuit(spec) : buildOpenRoad(spec, spec.type)

/** Stations up to the end of the first lap, or of the whole road when it is open. */
export const drawnStations = (r: Route) => r.lap ? r.lap / r.ds + 1 : r.n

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
