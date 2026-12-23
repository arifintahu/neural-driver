// Generates a race circuit: a closed loop, laid out as one long road of three laps.

import { lerp, rng } from './math'
import type { Route, RouteSpec } from './route'

type Point = [x: number, z: number]

export const LAPS = 3
const DS = 2, LAP = 1500, M = LAP / DS
/** Stations after the third lap, so that the road goes on behind the finish. */
const RUN_OUT = 60
const START = 20
const HALF = 5
const TIGHTEST = 18, SHORTEST_STRAIGHT = 120, SEPARATION = 35
/** Parts closer than this along the road are neighbours. */
const SEPARATE_AFTER = 120
const MAX_ATTEMPTS = 200

export function buildCircuit(spec: RouteSpec): Route {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const route = attemptCircuit(spec, attempt)
    if (route) return route
  }
  throw new Error(`No valid circuit for seed ${spec.seed} after ${MAX_ATTEMPTS} attempts`)
}

function attemptCircuit(spec: RouteSpec, attempt: number): Route | null {
  const r = rng(spec.seed * 31 + attempt * 7919)
  const loop = scaled(smooth(corners(r)))
  const { heading, turn } = headings(loop)
  const bend = (i: number) => Math.abs((i === M - 1 ? heading[0] + turn : heading[i + 1]) - heading[i]) / DS

  // Twice around, because the longest straight may cross the first point.
  let tightest = Infinity, run = 0, longest = 0, endsAt = 0
  for (let i = 0; i < 2 * M; i++) {
    const b = bend(i % M)
    tightest = Math.min(tightest, 1 / Math.max(b, 1e-6))
    run = b < 1 / 250 ? run + 1 : 0
    if (run > longest && run < M) { longest = run; endsAt = i }
  }
  if (tightest < TIGHTEST || longest * DS < SHORTEST_STRAIGHT || !apart(loop)) return null

  const first = (endsAt - Math.round(longest / 2) + M) % M
  const n = M * LAPS + 1 + RUN_OUT, phase = r() * Math.PI * 2
  const x = new Float64Array(n), y = new Float64Array(n), z = new Float64Array(n), h = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const at = first + i, m = at % M
    x[i] = loop[m][0]
    z[i] = loop[m][1]
    y[i] = 12 + 4 * Math.sin(2 * Math.PI * m / M + phase) + 1.2 * Math.sin(6 * Math.PI * m / M + phase * 2)
    h[i] = heading[m] + Math.floor(at / M) * turn
  }
  return {
    spec, n, ds: DS, length: (n - 1) * DS, half: HALF, x, y, z, heading: h,
    startS: START, finishS: START + LAP * LAPS, lap: LAP, ice: []
  }
}

/** Points around an ellipse, some pushed in and some out. */
function corners(r: () => number): Point[] {
  const count = 7 + Math.floor(r() * 4)
  return Array.from({ length: count }, (_, i) => {
    const angle = (i + 0.35 * (r() - 0.5) * 2) / count * Math.PI * 2, reach = 0.5 + r() * 0.75
    return [Math.sin(angle) * reach * 1.5, Math.cos(angle) * reach]
  })
}

/** Averaging along the line turns corners into bends, and leaves long sides straight. */
function smooth(line: Point[]): Point[] {
  for (const reach of [14, 9, 5]) {
    const even = resample(line)
    line = even.map((_, i) => {
      let x = 0, z = 0
      for (let j = -reach; j <= reach; j++) {
        const p = even[(i + j + M) % M]
        x += p[0]
        z += p[1]
      }
      return [x / (2 * reach + 1), z / (2 * reach + 1)]
    })
  }
  return resample(line)
}

function scaled(loop: Point[]): Point[] {
  const around = loop.reduce((sum, p, i) => sum + distance(p, loop[(i + 1) % M]), 0)
  return loop.map(([x, z]) => [x * LAP / around, z * LAP / around])
}

/** Headings without jumps, and how much they grow in one lap. */
function headings(loop: Point[]) {
  const heading: number[] = []
  let last = 0
  for (let i = 0; i < M; i++) {
    const a = loop[(i + M - 1) % M], b = loop[(i + 1) % M]
    let h = Math.atan2(b[0] - a[0], b[1] - a[1])
    while (h - last > Math.PI) h -= Math.PI * 2
    while (h - last < -Math.PI) h += Math.PI * 2
    heading.push(h)
    last = h
  }
  const turn = Math.round((heading[M - 1] - heading[0]) / (Math.PI * 2)) * Math.PI * 2
  return { heading, turn }
}

function apart(loop: Point[]): boolean {
  const near = SEPARATE_AFTER / DS
  for (let i = 0; i < M; i += 4) for (let j = i + near; j < M && i + M - j >= near; j += 4) {
    if (distance(loop[i], loop[j]) < SEPARATION) return false
  }
  return true
}

const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])

/** The same closed line with M points at equal distances. */
function resample(line: Point[]): Point[] {
  const upTo = [0]
  line.forEach((p, i) => upTo.push(upTo[i] + distance(p, line[(i + 1) % line.length])))
  let k = 0
  return Array.from({ length: M }, (_, i) => {
    const d = i / M * upTo[line.length]
    while (upTo[k + 1] < d) k++
    const t = (d - upTo[k]) / (upTo[k + 1] - upTo[k]), a = line[k], b = line[(k + 1) % line.length]
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]
  })
}
