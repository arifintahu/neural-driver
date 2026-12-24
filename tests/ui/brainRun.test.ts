import { expect, it } from 'vitest'
import { setbacks } from '../../src/core/exam'
import { rng } from '../../src/core/math'
import { createStudent } from '../../src/core/student'
import { FIRST_CHOICE } from '../../src/game/choice'
import { createRun } from '../../src/ui/brainRun'

it('starts again when the AI keeps crashing, instead of showing the same crash forever', () => {
  const student = createStudent(rng(1), 'coast')
  student.setup = { ...FIRST_CHOICE.route, obstacles: 'lots', car: 'crossover', sensors: FIRST_CHOICE.sensors }
  const run = createRun(student, FIRST_CHOICE)
  let starts = 0, most = 0
  for (let k = 0, before = run.drive(); k < 10 * 60 * 50; k++) {
    run.step()
    if (run.drive() !== before) starts++
    before = run.drive()
    most = Math.max(most, setbacks(before))
  }
  expect(starts).toBeGreaterThan(1)
  expect(most).toBeLessThan(3)
})
