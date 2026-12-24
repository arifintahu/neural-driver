// The ready-made drivers that come with the game, one for each kind of road, in public/drivers.

import { CARS, type CarSpec } from '../core/cars'
import { runFull } from '../core/exam'
import { createPilot, type Weights } from '../core/pilot'
import { ROUTE_TYPES, type RouteSpec, type RouteType } from '../core/route'
import { DEFAULT_SENSORS } from '../core/sensors'
import type { Student } from '../core/student'
import { importAi } from './aiFile'
import type { Choice } from './choice'

export type Measured = {
  /** 0..1 */
  finishRate: number
  /** Finished without being put back on the road, 0..1. */
  cleanRate: number
  /** Of the finished runs, in seconds, penalties included. */
  medianTime: number
}
export type ManifestEntry = Measured & {
  route: RouteType
  version: number
  date: string
  file: string
  /** The version before it, measured on the same roads. */
  previous: Measured & { version: number } | null
}
export type ReadyMade = { entry: ManifestEntry; student: Student }
export type ReadyMades = Partial<Record<RouteType, ReadyMade>>
export type Run = { spec: RouteSpec; car: CarSpec }

/** Roads that decide about a release. They are never used for practice. */
const RELEASE_SEEDS = Array.from({ length: 20 }, (_, i) => 7001 + i)

/** 20 roads in each weather, 4 with each car. */
export const releaseRuns = (type: RouteType): Run[] =>
  (['clear', 'rain', 'fog', 'night'] as const).flatMap(weather => RELEASE_SEEDS.map((seed, i) =>
    ({ spec: { type, seed, weather, obstacles: seed % 2 ? 'lots' : 'some' }, car: CARS[i % CARS.length] })))

export function measure(w: Weights, runs: Run[]): Measured {
  const pilot = createPilot(w, DEFAULT_SENSORS), finished = runs.map(r => runFull(pilot, r.spec, r.car)).filter(r => r.finished)
  const times = finished.map(r => r.time).sort((a, b) => a - b)
  return {
    finishRate: finished.length / runs.length,
    cleanRate: finished.filter(r => r.setbacks === 0).length / runs.length,
    medianTime: +(times[times.length >> 1] ?? 0).toFixed(1)
  }
}

export function shouldRelease(next: Measured, current: Measured | null): boolean {
  if (!current || next.finishRate > current.finishRate) return true
  return next.finishRate === current.finishRate && next.medianTime < current.medianTime
}

/** The driver of this kind of road. None of them ever met slow cars. */
export const readyMadeFor = (all: ReadyMades, { route }: Choice): ReadyMade | null =>
  route.obstacles === 'traffic' ? null : all[route.type] ?? null

/** Without those that are missing or cannot be read. The game works without them. */
export async function loadReadyMades(fetcher: typeof fetch = fetch): Promise<ReadyMades> {
  const get = async (file: string) => {
    const response = await fetcher(`/drivers/${file}`)
    if (!response.ok) throw new Error(`${file} is missing`)
    return response
  }
  const load = async (entry: ManifestEntry): Promise<ReadyMades> => {
    try {
      const student = importAi(await (await get(entry.file)).text())
      return typeof student !== 'string' && student.route === entry.route ? { [entry.route]: { entry, student } } : {}
    } catch {
      return {}
    }
  }
  try {
    const manifest: unknown = await (await get('manifest.json')).json()
    const entries = Array.isArray(manifest) ? manifest.filter(isEntry) : []
    return Object.assign({}, ...await Promise.all(entries.map(load)))
  } catch {
    return {}
  }
}

function isEntry(x: any): x is ManifestEntry {
  const measured = (m: any) => [m?.version, m?.finishRate, m?.cleanRate, m?.medianTime].every(Number.isFinite)
  return ROUTE_TYPES.includes(x?.route) && typeof x.file === 'string' && measured(x) && (x.previous === null || measured(x.previous))
}
