// Fixed obstacles, placed in groups on the right side. The left side always stays free.

import { rng } from './math'
import { pointAt, type Route, type RouteType } from './route'

export type Obstacle = {
  kind: 'cone' | 'barrier' | 'rock' | 'log' | 'drift' | 'car'
  x: number
  y: number
  z: number
  r: number
  s: number
  offset: number
  heading: number
  group: number
}
export type ObstacleGroup = { kind: 'cones' | 'roadworks' | 'rocks' | 'log' | 'drift'; fromS: number; toS: number }
export type ObstacleSet = { items: Obstacle[]; groups: ObstacleGroup[] }

export const WIDEST_CAR = 2.0
export const MIN_GAP = WIDEST_CAR + 0.8

/** Every car fits between the left edge and this far from it. */
const FREE = MIN_GAP + 0.1

const SPACING = { some: 250, lots: 100 }
const CLEAR_ENDS = 200
/** On a circuit, before and after the start line. */
const CLEAR_START = 100
const ROADWORKS_LENGTH = 40
const TAPER_LENGTH = 15
const CONE_R = 0.3
const BARRIER_R = 0.6
const LOG_R = 0.3
const DRIFT_R = 1.2

/** Adds obstacles from `s` on. Returns what it was and where it ended. */
type Place = (
  s: number, r: () => number, half: number, add: (kind: Obstacle['kind'], s: number, offset: number, r: number) => void
) => { kind: ObstacleGroup['kind']; toS: number }

const cones: Place = (s, r, _, add) => {
  const count = r() < 0.5 ? 2 : 3
  let at = s
  for (let k = 0; k < count; k++) {
    if (k > 0) at += 6 + r() * 4
    add('cone', at, 0.8 + r() * 2.6, CONE_R)
  }
  return { kind: 'cones', toS: at }
}

const roadworks: Place = (s, _, __, add) => {
  for (let k = 0; k < 5; k++) add('cone', s + (k / 4) * TAPER_LENGTH, 3.6 - 3 * (k / 4), CONE_R)
  for (let d = TAPER_LENGTH + 5; d <= ROADWORKS_LENGTH; d += 5) add('barrier', s + d, 1.6, BARRIER_R)
  return { kind: 'roadworks', toS: s + ROADWORKS_LENGTH }
}

const rocks: Place = (s, r, half, add) => {
  const count = 1 + Math.floor(r() * 3)
  let at = s
  for (let k = 0; k < count; k++) {
    if (k > 0) at += 6 + r() * 4
    const size = 0.5 + r() * 0.4, inner = FREE - half + size
    add('rock', at, inner + r() * (half - inner), size)
  }
  return { kind: 'rocks', toS: at }
}

/** Lies across the right side of the road. */
const log: Place = (s, r, half, add) => {
  const inner = FREE - half + LOG_R + r() * 1.5
  for (let offset = half; offset >= inner; offset -= 0.5) add('log', s, offset, LOG_R)
  return { kind: 'log', toS: s }
}

/** Snow blown onto the right side. */
const drift: Place = (s, r, half, add) => {
  const offset = half - 0.6 - r() * 1.4
  for (let k = 0; k < 3; k++) add('drift', s + k * 1.5, offset, DRIFT_R)
  return { kind: 'drift', toS: s + 3 }
}

const PICK: Record<RouteType, (r: () => number) => Place> = {
  coast: r => r() < 1 / 3 ? roadworks : cones,
  circuit: () => cones,
  forest: r => r() < 0.4 ? log : rocks,
  snow: r => r() < 0.5 ? drift : rocks
}

export function placeObstacles(route: Route): ObstacleSet {
  const { type, seed, obstacles } = route.spec
  const items: Obstacle[] = [], groups: ObstacleGroup[] = []
  if (obstacles === 'none' || obstacles === 'traffic') return { items, groups }

  const r = rng(seed * 101 + 17), spacing = SPACING[obstacles]
  const from = route.lap ? route.startS + CLEAR_START : CLEAR_ENDS
  const to = route.lap ? route.startS + route.lap - CLEAR_START : route.finishS - CLEAR_ENDS
  let s = from + r() * spacing * 0.5
  while (s + ROADWORKS_LENGTH <= to) {
    const place = PICK[type](r)
    const { kind, toS } = place(s, r, route.half, (kind, s, offset, r) =>
      items.push({ kind, ...pointAt(route, s, offset), r, s, offset, group: groups.length }))
    groups.push({ kind, fromS: s, toS })
    s += spacing * (0.6 + r() * 0.8)
  }

  if (route.lap) {
    const { lap } = route, once = [...items], first = [...groups]
    for (let k = 1; k * lap < route.finishS - route.startS; k++) {
      items.push(...once.map(o => ({ ...o, s: o.s + k * lap, group: o.group + k * first.length })))
      groups.push(...first.map(g => ({ ...g, fromS: g.fromS + k * lap, toS: g.toS + k * lap })))
    }
  }
  return { items, groups }
}

/** Width of the widest free strip at the tightest point of the road. */
export function narrowestGap(route: Route, items: Obstacle[]): number {
  const reach = 3, step = 0.5
  let narrowest = route.half * 2
  for (let s = 0; s <= route.length; s += step) {
    const near = items.filter(o => Math.abs(o.s - s) <= reach)
    if (!near.length) continue
    const p = pointAt(route, s, 0)
    const fx = Math.sin(p.heading), fz = Math.cos(p.heading)
    const blocked: [number, number][] = []
    for (const o of near) {
      const dx = o.x - p.x, dz = o.z - p.z
      const along = dx * fx + dz * fz
      if (Math.abs(along) >= o.r) continue
      const across = -dx * fz + dz * fx
      const reachAcross = Math.sqrt(o.r * o.r - along * along)
      blocked.push([across - reachAcross, across + reachAcross])
    }
    blocked.sort((a, b) => a[0] - b[0])
    let widest = 0, edge = -route.half
    for (const [lo, hi] of blocked) {
      widest = Math.max(widest, lo - edge)
      edge = Math.max(edge, hi)
    }
    narrowest = Math.min(narrowest, Math.max(widest, route.half - edge))
  }
  return narrowest
}
