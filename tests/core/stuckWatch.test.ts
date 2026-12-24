import { expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { createDrive, resetCar } from '../../src/core/drive'
import { createStuckWatch } from '../../src/core/stuckWatch'

const make = () => {
  const d = createDrive({ type: 'coast', seed: 1, weather: 'clear', obstacles: 'none' }, CROSSOVER, false)
  d.status = 'driving'
  return d
}
/** Steps until it reports, at most `limit`. */
const count = (watch: ReturnType<typeof createStuckWatch>, d: ReturnType<typeof make>, limit = 1000) => {
  for (let k = 1; k <= limit; k++) if (watch.step(d)) return k
  return null
}

it('reports a car after 5 seconds without 1 m of progress, and again 5 seconds later', () => {
  const d = make(), watch = createStuckWatch()
  watch.step(d)
  expect(count(watch, d)).toBe(250)
  expect(count(watch, d)).toBe(250)
})

it('starts again with every metre', () => {
  const d = make(), watch = createStuckWatch()
  watch.step(d)
  for (let k = 0; k < 240; k++) watch.step(d)
  d.place = { ...d.place, s: d.place.s + 1.1 }
  watch.step(d)
  expect(count(watch, d)).toBe(250)
})

it('starts again after a setback, from where the car was put back', () => {
  const d = make(), watch = createStuckWatch()
  d.place = { ...d.place, s: 500 }
  watch.step(d)
  for (let k = 0; k < 240; k++) watch.step(d)
  resetCar(d, 'crash')
  d.place = { ...d.place, s: 480 }
  watch.step(d)
  d.place = { ...d.place, s: 482 }
  watch.step(d)
  expect(count(watch, d)).toBe(250)
})

it('does not count while the drive waits', () => {
  const d = make()
  d.status = 'waiting'
  expect(count(createStuckWatch(), d)).toBeNull()
})
