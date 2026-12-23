import { expect, it } from 'vitest'
import { createKeyboardPlayer, recordDrive } from '../../src/core/keyboardPlayer'
import { rng } from '../../src/core/math'
import { isUsable } from '../../src/core/pilot'
import type { Setup } from '../../src/core/practice'
import type { Taught } from '../../src/core/recording'
import { createStudent } from '../../src/core/student'
import { createTraining, runLesson } from '../../src/core/training'

const setup: Setup = { type: 'coast', weather: 'clear', obstacles: 'some', car: 'crossover', sensors: 'all' }
const { recording } = recordDrive(1010, createKeyboardPlayer(5, 0.04)).taught as Taught

it('copies, then counts lessons', () => {
  const training = createTraining(createStudent(rng(1)), [recording], recording.route, setup, rng(2))
  training.copy(() => true)
  const copied = training.endCopy()
  expect(copied).toMatchObject({ drivesTaught: 1, lessons: 0 })
  expect(copied.latestScore).not.toBeNull()
  const after = runLesson(training)
  expect(after).toMatchObject({ lessons: 1, sinceTeaching: 1 })
  expect(after.runs).toBeGreaterThan(5)
  expect(after.latest).not.toEqual(copied.latest)
  expect(runLesson(training).runs).toBeGreaterThan(after.runs)
}, 60000)

it('recovers when learning breaks down', () => {
  const student = createStudent(rng(1)), broken = structuredClone(recording)
  broken.actions.fill(NaN)
  const training = createTraining(student, [broken], recording.route, setup, rng(2))
  const first = runLesson(training), second = runLesson(training)
  expect(first.latest).toBe(student.best)
  expect(first.scores).toEqual([])
  expect([first.lessons, second.lessons]).toEqual([1, 2])
  expect(isUsable(second.best) && isUsable(second.latest)).toBe(true)
}, 60000)
