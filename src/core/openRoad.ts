// Generates the roads that lead from one place to another: coast, forest and snow.

import { rng } from './math'
import type { Route, RouteSpec, RouteType } from './route'

type Shape = {
  length: number
  half: number
  /** Tightest bends: `min + r * r * more` metres. */
  radius: { min: number; more: number }
  /** How far a bend turns away from straight on: `0.25 + r * turn` radians. */
  turn: number
  straight: { min: number; more: number }
  firstStraight: number
  /** Distance between parts of the road that are not neighbours. */
  separation: number
  height: { base: number; waves: [size: number, metres: number][]; climb: number }
}

const SHAPES: Record<Exclude<RouteType, 'circuit'>, Shape> = {
  coast: {
    length: 5000, half: 4, radius: { min: 50, more: 200 }, turn: 1, straight: { min: 30, more: 170 },
    firstStraight: 150, separation: 60, height: { base: 16, waves: [[7, 170], [3, 67]], climb: 0 }
  },
  forest: {
    length: 3500, half: 3.5, radius: { min: 22, more: 70 }, turn: 1.1, straight: { min: 15, more: 70 },
    firstStraight: 80, separation: 40, height: { base: 20, waves: [[6, 120], [2, 45]], climb: 0 }
  },
  snow: {
    length: 4500, half: 4, radius: { min: 35, more: 120 }, turn: 1.15, straight: { min: 20, more: 110 },
    firstStraight: 80, separation: 50, height: { base: 20, waves: [[0, 1], [2.2, 80]], climb: 38 }
  }
}
const DS = 2
/** Sections closer than this along the road are neighbours, not separate sections. */
const SEPARATE_AFTER = 300
const MAX_ATTEMPTS = 50

export function buildOpenRoad(spec: RouteSpec, type: keyof typeof SHAPES): Route {
  const shape = SHAPES[type]
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const route = attemptRoad(spec, shape, attempt)
    if (separation(route) < shape.separation) continue
    if (type === 'snow') route.ice = icePatches(route)
    return route
  }
  throw new Error(`No valid ${type} road for seed ${spec.seed} after ${MAX_ATTEMPTS} attempts`)
}

function attemptRoad(spec: RouteSpec, shape: Shape, attempt: number): Route {
  const { length, half, radius: { min, more }, straight, height: { base, waves, climb } } = shape
  const n = length / DS + 1, r = rng(spec.seed * 31 + attempt * 7919)
  const headings: number[] = []
  const push = (count: number, at: (t: number) => number) => {
    for (let k = 1; k <= count && headings.length < n; k++) headings.push(at(k / count))
  }

  let side = r() < 0.5 ? -1 : 1
  let current = 0
  push(shape.firstStraight / DS, () => 0)
  while (headings.length < n) {
    const target = side * (0.25 + r() * shape.turn)
    side = -side
    const turn = target - current, from = current
    const radius = min + r() * r() * more
    // Smoothstep is steepest at 1.5x its mean slope, so this length makes `radius` the tightest point.
    const bend = 1.5 * Math.abs(turn) * radius
    push(Math.max(8, Math.round(bend / DS)), t => from + turn * t * t * (3 - 2 * t))
    current = target
    push(Math.round((straight.min + r() * straight.more) / DS), () => target)
  }

  const x = new Float64Array(n), y = new Float64Array(n), z = new Float64Array(n)
  const p0 = r() * Math.PI * 2, p1 = r() * Math.PI * 2
  for (let i = 0; i < n; i++) {
    const s = i * DS
    y[i] = base + waves[0][0] * Math.sin(s / waves[0][1] + p0) + waves[1][0] * Math.sin(s / waves[1][1] + p1)
    if (climb) y[i] += climb * (1 - Math.cos(Math.PI * 2 * s / length))
    if (i > 0) {
      x[i] = x[i - 1] + Math.sin(headings[i]) * DS
      z[i] = z[i - 1] + Math.cos(headings[i]) * DS
    }
  }
  return {
    spec, n, ds: DS, length, half, x, y, z,
    heading: Float64Array.from(headings), startS: 20, finishS: length - 80, lap: null, ice: []
  }
}

function separation(r: Route): number {
  let best = Infinity
  for (let i = 0; i < r.n; i += 5) for (let j = i + SEPARATE_AFTER / DS + 1; j < r.n; j += 5) {
    best = Math.min(best, Math.hypot(r.x[i] - r.x[j], r.z[i] - r.z[j]))
  }
  return best
}

/** Ice in a bend cannot be driven by every car, so it is only where the road is nearly straight. */
function icePatches(route: Route): Route['ice'] {
  const r = rng(route.spec.seed * 7 + 5), ice: Route['ice'] = []
  const straight = (from: number, to: number) => {
    for (let i = Math.floor(from / DS); i < to / DS; i++) {
      if (Math.abs(route.heading[i + 1] - route.heading[i]) / DS >= 1 / 150) return false
    }
    return true
  }
  for (let s = 200; s < route.finishS - 100; s += 250 + r() * 300) {
    const end = s + 25 + r() * 25
    if (straight(s - 20, end + 30)) ice.push([s, end])
  }
  return ice
}
