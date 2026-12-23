// Checks the promise of the game: one clean drive and 10 lessons beat 10 lessons alone in 4 of 5 seeds.
// Run with `npm run check:learning`. Takes a few minutes.

import { createKeyboardPlayer, recordDrive } from '../src/core/keyboardPlayer'
import { rng } from '../src/core/math'
import type { Setup } from '../src/core/practice'
import type { Recording } from '../src/core/recording'
import { createStudent, type Student } from '../src/core/student'
import { createTraining, runLesson } from '../src/core/training'

const LESSONS = 10, SEEDS = [1, 2, 3, 4, 5], NEEDED = 4, MOST_BATCHES = 2000
const setup: Setup = { type: 'coast', weather: 'clear', obstacles: 'some', car: 'crossover', sensors: 'all' }

function cleanDrive(seed: number): Recording {
  for (let s = seed; ; s++) {
    const { drive, taught } = recordDrive(s, createKeyboardPlayer(5, 0.04))
    if (drive.penalty === 0 && typeof taught === 'object') return taught.recording
  }
}

function train(seed: number, drive: Recording, teach: boolean): Student {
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
  for (let k = 0; k < LESSONS; k++) student = runLesson(training)
  const seconds = (performance.now() - began) / 1000 / LESSONS
  console.log(`seed ${seed} ${teach ? 'taught' : 'alone '} ${copied}${student.scores.map(percent).join(' ')}`
    + ` | best ${percent(student.bestExam!.score)}, ${seconds.toFixed(1)} s a lesson`)
  return student
}

const percent = (score: number) => `${Math.round(score * 100)}%`
const last = (s: Student) => s.scores[s.scores.length - 1]

let wins = 0
for (const seed of SEEDS) {
  const drive = cleanDrive(1000 + 10 * seed)
  if (last(train(seed, drive, true)) > last(train(seed, drive, false))) wins++
}
console.log(`The taught AI got further in ${wins} of ${SEEDS.length} seeds. Needed: ${NEEDED}.`)
if (wins < NEEDED) throw new Error('Teaching does not help enough.')
