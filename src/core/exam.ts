// Tests of the AI, without exploration: five roads of 1 km, then one full-length road.

import { carById, CROSSOVER, type CarSpec } from './cars'
import { createDrive, driveOn, resetCar, stepDrive, totalTime, type Drive } from './drive'
import { createPilot, type Weights } from './pilot'
import type { Setup } from './practice'
import type { RouteSpec } from './route'
import { createStuckWatch } from './stuckWatch'
import type { Input } from './vehicle'

export const TEST_SEEDS = [901, 902, 903, 904, 905], FULL_SEED = 906
const MOST_SETBACKS = 10, LONGEST_RUN = 720

/** `time` includes penalties. */
export type FullRun = { finished: boolean; time: number; setbacks: number }
export type Exam = {
  /** Mean distance on the five test roads, 0..1. */
  score: number
  /** How many of them were finished. */
  finished: number
  obstaclesPassed: number
  full: FullRun | null
}
type Driver = (d: Drive) => Input

const TEST_LENGTH = 1000
/** More than two cars can move towards each other in one step, in metres. */
const OVERTAKEN_WITHIN = 10

const roads = new Map<string, Drive>()
/** Test roads are used after every lesson, so they are built once. */
function roadFor(spec: RouteSpec): Drive {
  const key = JSON.stringify([spec.type, spec.seed, spec.weather, spec.obstacles])
  let road = roads.get(key)
  if (!road) roads.set(key, road = createDrive(spec, CROSSOVER, false))
  return road
}
const startOn = (spec: RouteSpec, car: CarSpec) => driveOn(roadFor(spec), car, false)

export const runExam = (w: Weights, setup: Setup): Exam => examine(createPilot(w, setup.sensors), setup)

export function examine(driver: Driver, { type, weather, obstacles, car: id }: Setup): Exam {
  const car = carById(id)
  let distance = 0, finished = 0, obstaclesPassed = 0
  for (const seed of TEST_SEEDS) {
    const d = startOn({ type, seed, weather, obstacles }, car), stuck = createStuckWatch()
    const from = d.place.s, gaps = new Map(d.traffic.map(t => [t, t.s - from]))
    let furthest = from
    // The first setback ends the road, and so does standing still.
    while (furthest < from + TEST_LENGTH && !stepDrive(d, driver(d)) && !stuck.step(d) && d.time < LONGEST_RUN) {
      furthest = Math.max(furthest, d.place.s)
      for (const [t, before] of gaps) {
        const gap = t.s - d.place.s
        gaps.set(t, gap)
        // On a circuit, one that is half a lap ahead suddenly counts as behind.
        if (before > 0 && gap <= 0 && before - gap < OVERTAKEN_WITHIN) obstaclesPassed++
      }
    }
    distance += Math.min(TEST_LENGTH, furthest - from)
    if (furthest >= from + TEST_LENGTH) finished++
    obstaclesPassed += d.obstacles.groups.filter(g => g.toS < furthest).length
  }
  return {
    score: distance / (TEST_LENGTH * TEST_SEEDS.length), finished, obstaclesPassed,
    full: finished === TEST_SEEDS.length ? runFull(driver, { type, seed: FULL_SEED, weather, obstacles }, car) : null
  }
}

/** A whole road by the rules of the game: setbacks cost time, and the drive goes on. */
export function runFull(driver: Driver, spec: RouteSpec, car: CarSpec): FullRun {
  const d = startOn(spec, car), stuck = createStuckWatch()
  while (d.status !== 'finished' && !gaveUp(d)) {
    stepDrive(d, driver(d))
    if (stuck.step(d)) resetCar(d, 'reset')
  }
  return { finished: d.status === 'finished', time: totalTime(d), setbacks: setbacks(d) }
}

export const setbacks = (d: Drive) => d.events.filter(e => e.kind !== 'finish').length

/** An AI that needs too long, or is put back too often, does not finish the road. `since` is where it took the wheel. */
export const gaveUp = (d: Drive, since = { setbacks: 0, time: 0 }) =>
  setbacks(d) - since.setbacks > MOST_SETBACKS || totalTime(d) - since.time >= LONGEST_RUN

/** Compares the score first, then whether the full road was finished, then the time. */
export function isBetter(a: Exam, b: Exam): boolean {
  if (Math.abs(a.score - b.score) > 0.005) return a.score > b.score
  if (!a.full?.finished) return false
  return !b.full?.finished || a.full.time < b.full.time
}
