// Ground height and surface for the coast: hills on the left, sea on the right.

import { clamp, fbm, lerp, smoothstep } from './math'
import { locate, type Place, type Route } from './route'

export type Surface = 'tarmac' | 'grass'
export type Ground = {
  height(x: number, z: number, hint?: number): number
  surface(offset: number): Surface
  /** The closest place on the road, or null when the road is more than 450 m away. */
  near(x: number, z: number): Place | null
}

export const SEA_LEVEL = 0

const FLAT_TO = 5.4
const BLEND_TO = 24
/** Beyond this the ground no longer depends on the road's height. It is less than the tightest
 *  bend radius, so the inside of a bend has no seam where the nearest section changes. */
const FREE_FROM = 46
const FAR = 450
const CELL = 20

export function createGround(route: Route): Ground {
  const nearestStation = stationGrid(route)
  const seed = route.spec.seed * 13.7

  /** `d` is the distance from the road, positive on the right. */
  const natural = (x: number, z: number, d: number) => {
    const rough = fbm(x * 0.012 + seed, z * 0.012 + 40, 4)
    if (d > 0) return lerp(14, -14, smoothstep(30, 110, d)) + (rough - 0.5) * 5
    return 14 + (rough - 0.5) * 8 + smoothstep(15, 220, -d) * (12 + 60 * fbm(x * 0.005 + 9, z * 0.005 + seed, 4))
  }

  return {
    surface: offset => Math.abs(offset) <= route.half ? 'tarmac' : 'grass',
    near(x, z) {
      const station = nearestStation(x, z)
      return station < 0 ? null : locate(route, x, z, station)
    },
    height(x, z, hint) {
      const station = hint ?? nearestStation(x, z)
      if (station < 0) return natural(x, z, farOffset(route, x, z))
      const p = locate(route, x, z, station)
      const away = Math.abs(p.offset)
      if (away <= FLAT_TO) return p.y
      const free = lerp(p.y, natural(x, z, p.offset), smoothstep(FLAT_TO, FREE_FROM, away))
      return lerp(p.y, free, smoothstep(FLAT_TO, BLEND_TO, away))
    }
  }
}

/** Which side of the road a far-away point is on. Beyond the ends, the road is taken to go straight on. */
function farOffset(route: Route, x: number, z: number): number {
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
  let minX = Infinity, maxX = -Infinity
  for (const x of route.x) { minX = Math.min(minX, x); maxX = Math.max(maxX, x) }
  minX -= FAR; maxX += FAR
  const minZ = route.z[0] - FAR, maxZ = route.z[route.n - 1] + FAR
  const w = Math.ceil((maxX - minX) / CELL) + 1, h = Math.ceil((maxZ - minZ) / CELL) + 1
  // Filled on first use: most cells are never asked for.
  const grid = new Int32Array(w * h).fill(-2)

  const scan = (x: number, z: number) => {
    let best = 0, bd = Infinity
    for (let i = 0; i < route.n; i += 4) {
      const d = (route.x[i] - x) ** 2 + (route.z[i] - z) ** 2
      if (d < bd) { bd = d; best = i }
    }
    return bd > (FAR + CELL) ** 2 ? -1 : best
  }

  return (x, z) => {
    const gx = Math.round((x - minX) / CELL), gz = Math.round((z - minZ) / CELL)
    if (gx < 0 || gz < 0 || gx >= w || gz >= h) return -1
    const k = gz * w + gx
    if (grid[k] === -2) grid[k] = scan(minX + gx * CELL, minZ + gz * CELL)
    const base = grid[k]
    if (base < 0) return -1
    let best = base, bd = Infinity
    for (let i = clamp(base - 25, 0, route.n - 1); i <= Math.min(route.n - 1, base + 25); i++) {
      const d = (route.x[i] - x) ** 2 + (route.z[i] - z) ** 2
      if (d < bd) { bd = d; best = i }
    }
    return best
  }
}
