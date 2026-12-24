// A simulated player teaches an AI, which then practises. For the checks in this folder.

import { carById } from '../src/core/cars'
import { createKeyboardPlayer, recordDrive } from '../src/core/keyboardPlayer'
import { rng } from '../src/core/math'
import type { Weights } from '../src/core/pilot'
import type { Setup } from '../src/core/practice'
import type { Recording } from '../src/core/recording'
import { createStudent, type Student } from '../src/core/student'
import { createTraining, runLesson } from '../src/core/training'

const MOST_BATCHES = 2000

/** The first drive from this seed on without a penalty. */
export function cleanDrive(seed: number, { type, weather, obstacles, car }: Setup): Recording {
  for (let s = seed; ; s++) {
    const { drive, taught } = recordDrive({ type, seed: s, weather, obstacles }, carById(car), createKeyboardPlayer(5, 0.04))
    if (drive.penalty === 0 && typeof taught === 'object') return taught.recording
  }
}

export function train(seed: number, drive: Recording, teach: boolean, lessons: number, setup: Setup, from?: Weights): Student {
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

export const percent = (score: number) => `${Math.round(score * 100)}%`
export const mean = (scores: number[]) => scores.reduce((sum, x) => sum + x, 0) / scores.length
