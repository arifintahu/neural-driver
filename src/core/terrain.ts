// Ground height beside and under the road, and the closest part of the road for any point.

import { clamp, fbm, lerp, smoothstep } from './math'
import { drawnStations, locate, type Place, type Route, type RouteType } from './route'

export type Ground = {
  height(x: number, z: number, hint?: number): number
  /** The closest place on the road, or null when the road is more than 450 m away. */
  near(x: number, z: number): Place | null
}

export const SEA_LEVEL = 0

/** The ground is flat this far beyond the edge of the road. */
const FLAT_BESIDE = 1.4
/**
 * From `flat` to `blend` metres from the road, its height fades into the ground's own height, and from `free`
 * on nothing depends on the closest part of the road any more. So `free` is less than the tightest bend and
 * than half the way to another part of the road, or there would be a step where the closest part changes.
 */
const EDGES: Record<RouteType, { blend: number; free: number }> = {
  coast: { blend: 24, free: 46 },
  circuit: { blend: 17, free: 17 },
  forest: { blend: 19, free: 19 },
  snow: { blend: 24, free: 24 }
}
const FAR = 450
const CELL = 20

export function createGround(route: Route): Ground {
  const nearestStation = stationGrid(route), natural = naturalHeight(route)
  const { blend, free } = EDGES[route.spec.type], flat = route.half + FLAT_BESIDE

  return {
    near(x, z) {
      const station = nearestStation(x, z)
      return station < 0 ? null : locate(route, x, z, station)
    },
    height(x, z, hint) {
      const station = hint ?? nearestStation(x, z)
      if (station < 0) return natural(x, z, farOffset(route, x, z))
      const p = locate(route, x, z, station)
      const away = Math.abs(p.offset)
      if (away <= flat) return p.y
      const own = lerp(p.y, natural(x, z, p.offset), smoothstep(flat, free, away))
      return lerp(p.y, own, smoothstep(flat, blend, away))
    }
  }
}

/** Height of the land without a road. `d` is the distance from the road, positive on the right. */
function naturalHeight(route: Route): (x: number, z: number, d: number) => number {
  const { type } = route.spec, seed = route.spec.seed * 13.7
  if (type === 'coast') return (x, z, d) => {
    const rough = fbm(x * 0.012 + seed, z * 0.012 + 40, 4)
    if (d > 0) return lerp(14, -14, smoothstep(30, 110, d)) + (rough - 0.5) * 5
    return 14 + (rough - 0.5) * 8 + smoothstep(15, 220, -d) * (12 + 60 * fbm(x * 0.005 + 9, z * 0.005 + seed, 4))
  }
  const base = landAround(route)
  const rough = type === 'forest' ? 8 : 3
  const rise = type === 'snow' ? 90 : 0
  return (x, z, d) => {
    const height = base(x, z) + (fbm(x * 0.012 + seed, z * 0.012 + 40, 4) - 0.5) * rough
    return rise ? height + smoothstep(20, 220, Math.abs(d)) * rise * fbm(x * 0.005 + 9, z * 0.005 + seed, 4) : height
  }
}

/** A smooth height for the whole land, close to the height of the road wherever the road is. */
function landAround(route: Route): (x: number, z: number) => number {
  const REACH = 30, known = new Map<number, number>()
  const at = (gx: number, gz: number) => {
    const key = gx * 100003 + gz
    let h = known.get(key)
    if (h === undefined) {
      let sum = 0, weights = 0
      for (let i = 0; i < drawnStations(route); i += 4) {
        const away = (route.x[i] - gx * CELL) ** 2 + (route.z[i] - gz * CELL) ** 2 + REACH * REACH
        const weight = 1 / (away * away)
        sum += route.y[i] * weight
        weights += weight
      }
      known.set(key, h = sum / weights)
    }
    return h
  }
  return (x, z) => {
    const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL), tx = x / CELL - gx, tz = z / CELL - gz
    return lerp(lerp(at(gx, gz), at(gx + 1, gz), tx), lerp(at(gx, gz + 1), at(gx + 1, gz + 1), tx), tz)
  }
}

/** Which side of the road a far-away point is on. Beyond the ends, the road is taken to go straight on. */
function farOffset(route: Route, x: number, z: number): number {
  // Only the coast has a different left and right side.
  if (route.spec.type !== 'coast') return FAR
  const last = route.n - 1
  if (z <= route.z[0]) return locate(route, x, z, 0).offset
  if (z >= route.z[last]) return locate(route, x, z, last).offset
  // The road always heads towards +z, so "right of the road" is simply a smaller x at the same z.
  let lo = 0, hi = last
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (route.z[mid] < z) lo = mid; else hi = mid
  }
  return x < route.x[lo] ? FAR : -FAR
}

/** Nearest-station lookup for any point, or -1 when the road is more than FAR away. */
function stationGrid(route: Route): (x: number, z: number) => number {
  const n = drawnStations(route), DIAGONAL = CELL * Math.SQRT2
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
  for (let i = 0; i < n; i++) {
    minX = Math.min(minX, route.x[i]); maxX = Math.max(maxX, route.x[i])
    minZ = Math.min(minZ, route.z[i]); maxZ = Math.max(maxZ, route.z[i])
  }
  minX -= FAR; maxX += FAR; minZ -= FAR; maxZ += FAR
  const w = Math.ceil((maxX - minX) / CELL) + 1, h = Math.ceil((maxZ - minZ) / CELL) + 1
  // Filled on first use: most cells are never asked for.
  const grid: (number[] | undefined)[] = new Array(w * h)

  /** Every station that can be the closest one for a point in this cell. */
  const candidates = (x: number, z: number) => {
    let nearest = Infinity
    for (let i = 0; i < n; i += 4) nearest = Math.min(nearest, (route.x[i] - x) ** 2 + (route.z[i] - z) ** 2)
    if (nearest > (FAR + CELL) ** 2) return []
    const reach = (Math.sqrt(nearest) + DIAGONAL) ** 2, list: number[] = []
    for (let i = 0; i < n; i++) if ((route.x[i] - x) ** 2 + (route.z[i] - z) ** 2 <= reach) list.push(i)
    return list
  }

  return (x, z) => {
    const gx = Math.round((x - minX) / CELL), gz = Math.round((z - minZ) / CELL)
    if (gx < 0 || gz < 0 || gx >= w || gz >= h) return -1
    const list = grid[gz * w + gx] ??= candidates(minX + gx * CELL, minZ + gz * CELL)
    let best = -1, bd = Infinity
    for (const i of list) {
      const d = (route.x[i] - x) ** 2 + (route.z[i] - z) ** 2
      // A circuit ends where it begins. The end is the better one, because the road goes on on both sides of it.
      if (d <= bd) { bd = d; best = i }
    }
    return best
  }
}
