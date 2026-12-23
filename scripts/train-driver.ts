// Trains the ready-made Coast driver, and releases it when it beats the one in public/drivers.
// Run with `npm run train:driver -- --seed 1 --lessons 60`.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { runExam, runFull } from '../src/core/exam'
import { CROSSOVER } from '../src/core/cars'
import { createKeyboardPlayer, recordDrive } from '../src/core/keyboardPlayer'
import { rng } from '../src/core/math'
import { createPilot, type Weights } from '../src/core/pilot'
import type { Setup } from '../src/core/practice'
import type { Recording } from '../src/core/recording'
import { afterCopy, createStudent } from '../src/core/student'
import { createTraining, runLesson } from '../src/core/training'
import { exportAi, importAi } from '../src/game/aiFile'
import { RELEASE_SEEDS, shouldRelease, type ManifestEntry } from '../src/game/readyMade'
import { DEFAULT_SENSORS } from '../src/core/sensors'

const option = (name: string, fallback: number) => {
  const at = process.argv.indexOf(`--${name}`)
  return at < 0 ? fallback : Number(process.argv[at + 1])
}
const seed = option('seed', 1), lessons = option('lessons', 60)
const DRIVES = 5, MOST_BATCHES = 5000, FOLDER = 'public/drivers', FILE = 'coast.json'
const setup: Setup = { type: 'coast', weather: 'clear', obstacles: 'some', car: 'crossover', sensors: DEFAULT_SENSORS }

/** The numbers as they are in the file, so that the driver that was measured is the one that ships. */
function rounded(w: Weights): Weights {
  const file = importAi(exportAi({ ...createStudent(rng(1), 'coast'), latest: w, best: w }, 5))
  if (typeof file === 'string') throw new Error(file)
  return file.best
}

function measure(w: Weights): Pick<ManifestEntry, 'finishRate' | 'noCrashRate' | 'medianTime'> {
  const runs = RELEASE_SEEDS.map(seed => runFull(createPilot(w, DEFAULT_SENSORS), { type: 'coast', seed, weather: 'clear', obstacles: 'some' }, CROSSOVER))
  const times = runs.filter(r => r.finished).map(r => r.time).sort((a, b) => a - b)
  return {
    finishRate: times.length / runs.length,
    noCrashRate: runs.filter(r => r.finished && r.setbacks === 0).length / runs.length,
    medianTime: +(times[times.length >> 1] ?? 0).toFixed(1)
  }
}

const drives: Recording[] = []
for (let s = 5000 + seed * 100; drives.length < DRIVES; s++) {
  const { drive, taught } = recordDrive({ type: 'coast', seed: s, weather: 'clear', obstacles: 'some' }, CROSSOVER, createKeyboardPlayer(5, 0.04))
  if (drive.penalty === 0 && typeof taught === 'object') drives.push(taught.recording)
}

const manifestPath = `${FOLDER}/manifest.json`
const released = (): ManifestEntry | null =>
  existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8'))[0] : null

const r = rng(seed * 7717)
let student = createStudent(r, 'coast'), best: { entry: ManifestEntry; w: Weights } | null = null
const training = createTraining(student, drives, drives[0].route, setup, r)
let checks = 0
training.copy(() => ++checks * 100 >= MOST_BATCHES)
student = training.endCopy()
for (let k = 0; k <= lessons; k++) {
  if (k > 0) student = runLesson(training)
  if (student.latestScore !== 1) continue
  const w = rounded(student.latest)
  const entry: ManifestEntry = {
    route: 'coast', version: 0, date: new Date().toISOString().slice(0, 10), file: FILE, ...measure(w)
  }
  if (!runExam(w, setup).full?.finished || !shouldRelease(entry, best?.entry ?? null)) continue
  best = { entry, w }
  console.log(`seed ${seed}, lesson ${k}: ${JSON.stringify(measure(w))}`)
}

if (!best) throw new Error('No version finished all test roads.')
const current = released()
if (shouldRelease(best.entry, current)) {
  const entry = { ...best.entry, version: (current?.version ?? 0) + 1 }
  const copy = { ...afterCopy(createStudent(rng(1), 'coast'), best.w, runExam(best.w, setup)), setup, drivesTaught: 0, copiedFrom: entry.version }
  mkdirSync(FOLDER, { recursive: true })
  writeFileSync(`${FOLDER}/${FILE}`, exportAi(copy, 5))
  writeFileSync(manifestPath, JSON.stringify([entry], null, 2) + '\n')
  console.log(`seed ${seed}: released version ${entry.version}`)
} else console.log(`seed ${seed}: not better than version ${current!.version}`)
