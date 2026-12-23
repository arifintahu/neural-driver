// Fixed obstacles, placed in groups on the right lane. The left lane is kept free for slow traffic.

import { rng } from './math'
import { pointAt, type Route } from './route'

export type Obstacle = {
  kind: 'cone' | 'barrier'
  x: number
  y: number
  z: number
  r: number
  s: number
  offset: number
  heading: number
  group: number
}
export type ObstacleGroup = { kind: 'cones' | 'roadworks'; fromS: number; toS: number }
export type ObstacleSet = { items: Obstacle[]; groups: ObstacleGroup[] }

export const WIDEST_CAR = 2.0
export const MIN_GAP = WIDEST_CAR + 0.8

const SPACING = { some: 250, lots: 100 }
const CLEAR_ENDS = 200
const ROADWORKS_LENGTH = 40
const TAPER_LENGTH = 15
const CONE_R = 0.3
const BARRIER_R = 0.6

export function placeObstacles(route: Route): ObstacleSet {
  const { seed, obstacles } = route.spec
  const items: Obstacle[] = [], groups: ObstacleGroup[] = []
  if (obstacles === 'none') return { items, groups }

  const r = rng(seed * 101 + 17)
  const spacing = SPACING[obstacles]
  const add = (kind: Obstacle['kind'], s: number, offset: number) => {
    const p = pointAt(route, s, offset)
    items.push({ kind, ...p, r: kind === 'cone' ? CONE_R : BARRIER_R, s, offset, group: groups.length })
  }

  let s = CLEAR_ENDS + r() * spacing * 0.5
  while (s + ROADWORKS_LENGTH <= route.finishS - CLEAR_ENDS) {
    if (r() < 1 / 3) {
      for (let k = 0; k < 5; k++) add('cone', s + (k / 4) * TAPER_LENGTH, 3.6 - 3 * (k / 4))
      for (let d = TAPER_LENGTH + 5; d <= ROADWORKS_LENGTH; d += 5) add('barrier', s + d, 1.6)
      groups.push({ kind: 'roadworks', fromS: s, toS: s + ROADWORKS_LENGTH })
    } else {
      const count = r() < 0.5 ? 2 : 3
      let at = s
      for (let k = 0; k < count; k++) {
        if (k > 0) at += 6 + r() * 4
        add('cone', at, 0.8 + r() * 2.6)
      }
      groups.push({ kind: 'cones', fromS: s, toS: at })
    }
    s += spacing * (0.6 + r() * 0.8)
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
