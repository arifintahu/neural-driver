// Trains a ready-made driver, and releases it when it beats the one in public/drivers.
// Run with `npm run train:driver -- --type snow --seed 1 --lessons 140`. Takes about 25 minutes.
// With `--dry` nothing is written.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { CARS, CROSSOVER } from '../src/core/cars'
import { copyDrives } from '../src/core/copy'
import { createDrive, type Drive } from '../src/core/drive'
import { runExam } from '../src/core/exam'
import { createKeyboardPlayer, recordDrive } from '../src/core/keyboardPlayer'
import { rng } from '../src/core/math'
import { createNets, weightsOf, type Weights } from '../src/core/pilot'
import { createPractice, pullAfter, UPDATES_PER_LESSON, type Setup } from '../src/core/practice'
import type { Recording } from '../src/core/recording'
import { ROUTE_TYPES, type RouteType } from '../src/core/route'
import { DEFAULT_SENSORS } from '../src/core/sensors'
import { afterCopy, createStudent } from '../src/core/student'
import { exportAi, importAi } from '../src/game/aiFile'
import { measure, releaseRuns, shouldRelease, type ManifestEntry } from '../src/game/readyMade'

const option = (name: string, fallback: string) => {
  const at = process.argv.indexOf(`--${name}`)
  return at < 0 ? fallback : process.argv[at + 1]
}
const type = option('type', '') as RouteType, seed = +option('seed', '1'), lessons = +option('lessons', '140')
if (!ROUTE_TYPES.includes(type)) throw new Error(`Use --type with one of ${ROUTE_TYPES.join(', ')}.`)

const WEATHERS = ['clear', 'rain', 'fog', 'night'] as const, WITHOUT_FOG = ['clear', 'rain', 'night'] as const
/** The AI only learns to drive in fog after it can drive. Together with the rest it never learned the snow pass. */
const LESSONS_WITHOUT_FOG = 50
const MOST_TRIES = 60, MOST_BATCHES = 6000, ROADS = 16, CHECK_EVERY = 5
const FOLDER = 'public/drivers', FILE = `${type}.json`, MANIFEST = `${FOLDER}/manifest.json`
const setup: Setup = { type, weather: 'clear', obstacles: 'some', car: 'crossover', sensors: DEFAULT_SENSORS }

const r = rng(seed * 7717), pick = <T>(all: readonly T[]) => all[Math.floor(r() * all.length)]
const say = (text: string) => console.log(`${type}, seed ${seed}: ${text}`)

/** The numbers as they are in the file, so that the driver that was measured is the one that ships. */
function rounded(w: Weights): Weights {
  const file = importAi(exportAi({ ...createStudent(rng(1), type), latest: w, best: w }, 5))
  if (typeof file === 'string') throw new Error(file)
  return file.best
}

// One clean drive by a simulated player for each car in each weather.
const drives: Recording[] = []
let road = 5000 + seed * 1000
for (const car of CARS) {
  for (const weather of WEATHERS) {
    for (let tries = 0; tries < MOST_TRIES; tries++, road++) {
      const { drive, taught } = recordDrive(
        { type, seed: road, weather, obstacles: road % 2 ? 'lots' : 'some' }, car, createKeyboardPlayer(5, 0.04)
      )
      if (drive.penalty > 0 || typeof taught !== 'object') continue
      drives.push(taught.recording)
      road++
      break
    }
  }
}
say(`${drives.length} clean drives`)

const nets = createNets(r)
let copied = 0, lesson = 0
copyDrives(nets, drives, DEFAULT_SENSORS, r, () => ++copied * 100 >= MOST_BATCHES)

const roads = Array.from({ length: ROADS }, (_, i) =>
  createDrive({ type, seed: 1e6 + Math.floor(r() * 1e6), weather: 'clear', obstacles: i % 2 ? 'lots' : 'some' }, CROSSOVER, false))
/** The weather only changes the grip and the sensors, so the road can stay the same. */
const vary = (): Drive => {
  const base = pick(roads), weather = pick(lesson <= LESSONS_WITHOUT_FOG ? WITHOUT_FOG : WEATHERS)
  return { ...base, spec: pick(CARS), route: { ...base.route, spec: { ...base.route.spec, weather } } }
}
const practice = createPractice(nets, drives[0].route, CROSSOVER, drives, r, true, DEFAULT_SENSORS, vary)

/** Reliable first, also with the worst car in the worst weather, then without setbacks, then fast. */
function score(w: Weights): number {
  const each = WEATHERS.flatMap(weather => CARS.map(car => measure(w, [8001, 8002, 8003, 8004].map(seed =>
    ({ spec: { type, seed, weather, obstacles: seed % 2 ? 'lots' : 'some' }, car })))))
  const mean = (of: (m: typeof each[number]) => number) => each.reduce((sum, m) => sum + of(m), 0) / each.length
  return mean(m => m.finishRate) + Math.min(...each.map(m => m.finishRate)) / 2
    + mean(m => m.cleanRate) / 2 - mean(m => m.medianTime) / 5000
}

let best: { w: Weights; score: number; lesson: number } | null = null
for (; lesson <= lessons; lesson++) {
  if (lesson > 0) {
    for (let k = 0; k < UPDATES_PER_LESSON; k++) {
      while (!practice.step());
      while (!practice.learn(pullAfter(lesson, drives.length)));
    }
  }
  if (lesson % CHECK_EVERY) continue
  const w = rounded(weightsOf(nets)), points = score(w)
  say(`lesson ${lesson}, score ${points.toFixed(3)}`)
  if (points > (best?.score ?? -Infinity)) best = { w, score: points, lesson }
}
if (!best) throw new Error('There was no lesson.')

const next = measure(best.w, releaseRuns(type))
say(`best after lesson ${best.lesson}: ${JSON.stringify(next)}`)

const path = `${FOLDER}/${FILE}`, current = existsSync(path) ? importAi(readFileSync(path, 'utf8')) : null
if (typeof current === 'string') throw new Error(`${path} cannot be read.`)
const before = current && { version: current.copiedFrom!, ...measure(current.best, releaseRuns(type)) }
if (before) say(`version ${before.version}: ${JSON.stringify(before)}`)

if (!shouldRelease(next, before)) say('not better, nothing released')
else if (process.argv.includes('--dry')) say('better, but this was a dry run')
else {
  const version = (before?.version ?? 0) + 1
  const entry: ManifestEntry = { route: type, version, date: new Date().toISOString().slice(0, 10), file: FILE, ...next, previous: before }
  const student = { ...afterCopy(createStudent(rng(1), type), best.w, runExam(best.w, setup)), setup, drivesTaught: 0, copiedFrom: version }
  // Read again, because other roads may have been released in the meantime.
  const others: ManifestEntry[] = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : []
  const all = [...others.filter(e => e.route !== type), entry]
  mkdirSync(FOLDER, { recursive: true })
  writeFileSync(path, exportAi(student, 5))
  writeFileSync(MANIFEST, JSON.stringify(ROUTE_TYPES.flatMap(t => all.filter(e => e.route === t)), null, 2) + '\n')
  say(`released version ${version}`)
}
