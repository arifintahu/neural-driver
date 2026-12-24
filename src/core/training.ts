// One stretch of practice: copy the taught drives, then lesson after lesson of driving, learning and a test.

import { carById } from './cars'
import { copyDrives } from './copy'
import type { Drive } from './drive'
import { runExam, type Exam } from './exam'
import { createNets, isUsable, loadWeights, weightsOf, type Weights } from './pilot'
import { createPractice, pullAfter, UPDATES_PER_LESSON, type Setup } from './practice'
import type { Recording } from './recording'
import type { RouteSpec } from './route'
import { afterCopy, afterLesson, retest, type Student } from './student'

export type Training = {
  /** The AI as it was last tested. */
  student(): Student
  copy(timeIsUp: () => boolean): void
  /** Tests what was copied. */
  endCopy(): Student
  /** One step for all cars. True when it is time to learn. */
  step(): boolean
  /** Learns from one batch. True when driving can go on. */
  learn(): boolean
  /** True when it is time to call `endLesson`. */
  lessonIsOver(): boolean
  /** Tests the lesson. */
  endLesson(): Student
  cars(): Drive[]
}

const NO_EXAM: Exam = { score: 0, finished: 0, obstaclesPassed: 0, full: null }

export function createTraining(
  student: Student, drives: Recording[], own: RouteSpec, setup: Setup, rng: () => number
): Training {
  const other = drives.find(drive => drive.route.type !== setup.type)
  if (other) throw new Error(`A ${other.route.type} drive cannot teach a ${setup.type} AI`)
  const nets = createNets(rng), car = carById(setup.car)
  const exam = (w: Weights) => isUsable(w) ? runExam(w, setup) : NO_EXAM
  student = retest(student, setup, exam)
  loadWeights(nets, student.latest)
  const practise = (justCopied: boolean) => createPractice(nets, own, car, drives, rng, justCopied, setup.sensors)
  let practice = practise(false), updates = 0, runsBefore = 0

  /** Weights that were not kept take the optimiser's memory with them. */
  function restartFrom(w: Weights) {
    loadWeights(nets, w)
    practice = practise(false)
    runsBefore = 0
  }

  return {
    student: () => student,
    copy: timeIsUp => { copyDrives(nets, drives, setup.sensors, rng, timeIsUp) },
    endCopy() {
      const w = weightsOf(nets)
      student = afterCopy(student, w, exam(w))
      if (student.latest !== w) restartFrom(student.latest)
      else practice = practise(true)
      return student
    },
    step: () => practice.step(),
    learn() {
      const done = practice.learn(pullAfter(student.sinceTeaching, drives.length))
      if (done) updates++
      return done
    },
    lessonIsOver: () => updates >= UPDATES_PER_LESSON,
    endLesson() {
      const w = weightsOf(nets), runs = practice.runs()
      student = afterLesson(student, w, exam(w), runs - runsBefore)
      runsBefore = runs
      updates = 0
      if (student.latest !== w) restartFrom(student.latest)
      return student
    },
    cars: () => practice.cars()
  }
}

/** A whole lesson at once, for scripts and tests. */
export function runLesson(training: Training): Student {
  while (!training.lessonIsOver()) {
    while (!training.step());
    while (!training.learn());
  }
  return training.endLesson()
}
