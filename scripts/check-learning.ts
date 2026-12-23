// Checks the promises of the game, each in 4 of 5 seeds: one clean drive and 10 lessons beat 10 lessons alone,
// and after 30 lessons the taught AI has not forgotten anything.
// Run with `npm run check:learning`. Takes a few minutes.

import { createKeyboardPlayer, recordDrive } from '../src/core/keyboardPlayer'
import { rng } from '../src/core/math'
import type { Setup } from '../src/core/practice'
import type { Recording } from '../src/core/recording'
import { createStudent, type Student } from '../src/core/student'
import { createTraining, runLesson } from '../src/core/training'

const LESSONS = 10, LONG = 30, KEPT = 0.85, SEEDS = [1, 2, 3, 4, 5], NEEDED = 4, MOST_BATCHES = 2000
const setup: Setup = { type: 'coast', weather: 'clear', obstacles: 'some', car: 'crossover', sensors: 'all' }

function cleanDrive(seed: number): Recording {
  for (let s = seed; ; s++) {
    const { drive, taught } = recordDrive(s, createKeyboardPlayer(5, 0.04))
    if (drive.penalty === 0 && typeof taught === 'object') return taught.recording
  }
}

function train(seed: number, drive: Recording, teach: boolean, lessons: number): Student {
  const r = rng(seed * 7717)
  let student = createStudent(r)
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
  console.log(`seed ${seed} ${teach ? 'taught' : 'alone '} ${copied}${student.scores.map(percent).join(' ')}`
    + ` | best ${percent(student.bestExam!.score)}, ${seconds.toFixed(1)} s a lesson`)
  return student
}

const percent = (score: number) => `${Math.round(score * 100)}%`
const mean = (scores: number[]) => scores.reduce((sum, x) => sum + x, 0) / scores.length

let wins = 0, kept = 0
for (const seed of SEEDS) {
  const drive = cleanDrive(1000 + 10 * seed)
  const taught = train(seed, drive, true, LONG).scores, alone = train(seed, drive, false, LESSONS).scores
  if (taught[LESSONS - 1] > alone[LESSONS - 1]) wins++
  if (mean(taught.slice(-10)) >= KEPT) kept++
}
console.log(`The taught AI got further in ${wins} of ${SEEDS.length} seeds. Needed: ${NEEDED}.`)
console.log(`It kept ${percent(KEPT)} over lessons ${LONG - 9} to ${LONG} in ${kept} of ${SEEDS.length} seeds. Needed: ${NEEDED}.`)
if (wins < NEEDED) throw new Error('Teaching does not help enough.')
if (kept < NEEDED) throw new Error('The AI forgets what it learned.')
