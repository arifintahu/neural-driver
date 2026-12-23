// Checks the promises of the game, each in 4 of 5 seeds: one clean drive and 10 lessons beat 10 lessons alone,
// and after 30 lessons the taught AI has not forgotten anything.
// Run with `npm run check:learning`. Takes a few minutes.
// With `-- --type snow` it checks another kind of road instead: 20 lessons after one drive, from nothing and from a coast AI.

import { carById, type CarId } from '../src/core/cars'
import { createKeyboardPlayer, recordDrive } from '../src/core/keyboardPlayer'
import { rng } from '../src/core/math'
import type { Setup } from '../src/core/practice'
import type { Recording } from '../src/core/recording'
import type { Weights } from '../src/core/pilot'
import { createStudent, type Student } from '../src/core/student'
import type { RouteType } from '../src/core/route'
import { createTraining, runLesson } from '../src/core/training'
import { DEFAULT_SENSORS } from '../src/core/sensors'

const LESSONS = 10, LONG = 30, KEPT = 0.85, SEEDS = [1, 2, 3, 4, 5], NEEDED = 4, MOST_BATCHES = 2000
const COAST: Setup = { type: 'coast', weather: 'clear', obstacles: 'some', car: 'crossover', sensors: DEFAULT_SENSORS }

function cleanDrive(seed: number, { type, weather, obstacles, car }: Setup): Recording {
  for (let s = seed; ; s++) {
    const { drive, taught } = recordDrive({ type, seed: s, weather, obstacles }, carById(car), createKeyboardPlayer(5, 0.04))
    if (drive.penalty === 0 && typeof taught === 'object') return taught.recording
  }
}

function train(seed: number, drive: Recording, teach: boolean, lessons: number, setup: Setup, from?: Weights): Student {
  const r = rng(seed * 7717)
  let student = createStudent(r, setup.type, from)
  const training = createTraining(student, teach ? [drive] : [], drive.route, setup, r)
  let copied = ''
  if (teach) {
    let checks = 0
    training.copy(() => ++checks * 100 >= MOST_BATCHES)
    copied = `copy ${percent(training.endCopy().latestScore!)}, `
  }
  const began = performance.now()
  for (let k = 0; k < lessons; k++) student = runLesson(training)
  const seconds = (performance.now() - began) / 1000 / lessons
  console.log(`seed ${seed} ${setup.type} ${teach ? 'taught' : 'alone '}${from ? ' from coast' : ''} ${copied}${student.scores.map(percent).join(' ')}`
    + ` | best ${percent(student.bestExam!.score)}, ${seconds.toFixed(1)} s a lesson`)
  return student
}

const percent = (score: number) => `${Math.round(score * 100)}%`
const mean = (scores: number[]) => scores.reduce((sum, x) => sum + x, 0) / scores.length

function checkCoast() {
  let wins = 0, kept = 0
  for (const seed of SEEDS) {
    const drive = cleanDrive(1000 + 10 * seed, COAST)
    const taught = train(seed, drive, true, LONG, COAST).scores, alone = train(seed, drive, false, LESSONS, COAST).scores
    if (taught[LESSONS - 1] > alone[LESSONS - 1]) wins++
    if (mean(taught.slice(-10)) >= KEPT) kept++
  }
  console.log(`The taught AI got further in ${wins} of ${SEEDS.length} seeds. Needed: ${NEEDED}.`)
  console.log(`It kept ${percent(KEPT)} over lessons ${LONG - 9} to ${LONG} in ${kept} of ${SEEDS.length} seeds. Needed: ${NEEDED}.`)
  if (wins < NEEDED) throw new Error('Teaching does not help enough.')
  if (kept < NEEDED) throw new Error('The AI forgets what it learned.')
}

const BEST_CAR: Record<RouteType, CarId> = { coast: 'crossover', circuit: 'track', forest: 'jeep', snow: 'suv' }

function checkType(type: RouteType) {
  const setup: Setup = { ...COAST, type, car: BEST_CAR[type] }
  const means: Record<'nothing' | 'coast', number[]> = { nothing: [], coast: [] }
  for (const seed of [1, 2, 3]) {
    const drive = cleanDrive(1000 + 10 * seed, setup), known = train(seed, cleanDrive(1000 + 10 * seed, COAST), true, 10, COAST).best
    means.nothing.push(mean(train(seed, drive, true, 20, setup).scores.slice(-10)))
    means.coast.push(mean(train(seed, drive, true, 20, setup, known).scores.slice(-10)))
  }
  for (const [from, scores] of Object.entries(means)) {
    console.log(`${type}, starting from ${from}: mean of the last 10 lessons ${scores.map(percent).join(', ')}`)
  }
  // The game starts a new kind of road from the AI that was trained last.
  if (means.coast.filter(score => score >= 0.5).length < 2) throw new Error(`The AI does not learn to drive on the ${type}.`)
}

const at = process.argv.indexOf('--type')
if (at < 0) checkCoast()
else checkType(process.argv[at + 1] as RouteType)
