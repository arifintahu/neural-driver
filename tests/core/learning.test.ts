import { expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { createKeyboardPlayer, recordDrive } from '../../src/core/keyboardPlayer'
import { rng } from '../../src/core/math'
import type { Setup } from '../../src/core/practice'
import type { Taught } from '../../src/core/recording'
import { createStudent } from '../../src/core/student'
import { createTraining, runLesson } from '../../src/core/training'
import { DEFAULT_SENSORS } from '../../src/core/sensors'

const setup: Setup = { type: 'coast', weather: 'clear', obstacles: 'some', car: 'crossover', sensors: DEFAULT_SENSORS }

it('one drive teaches the AI to pass obstacles', () => {
  const { recording } = recordDrive({ type: 'coast', seed: 1010, weather: 'clear', obstacles: 'some' }, CROSSOVER, createKeyboardPlayer(5, 0.04)).taught as Taught
  const r = rng(7717)
  let student = createStudent(r, 'coast')
  const training = createTraining(student, [recording], recording.route, setup, r)
  let checks = 0
  training.copy(() => ++checks >= 20)
  training.endCopy()
  for (let k = 0; k < 5; k++) student = runLesson(training)
  expect(student.bestExam!.score).toBeGreaterThanOrEqual(0.7)
  expect(student.milestones.map(m => m.kind)).toContain('obstacle')
}, 120000)
