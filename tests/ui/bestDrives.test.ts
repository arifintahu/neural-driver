import { expect, it } from 'vitest'
import { bestKey, FIRST_CHOICE, type Choice } from '../../src/game/choice'
import type { BestTimes } from '../../src/game/storage'
import { compareSections, createBestDrifts, createBestDrives, driftLine } from '../../src/ui/bestDrives'

const on = (seed: number, car: Choice['car'] = 'crossover') => bestKey({ car, route: { ...FIRST_CHOICE.route, seed } })

it('returns the best earlier drive on the same road, and keeps the fastest', () => {
  const best = createBestDrives()
  expect(best.add(on(3), [10, 20, 30, 40])).toBeNull()
  expect(best.add(on(3), [11, 22, 33, 44])).toEqual([10, 20, 30, 40])
  expect(best.add(on(3), [9, 18, 27, 36])).toEqual([10, 20, 30, 40])
  expect(best.add(on(3), [9, 18, 27, 37])).toEqual([9, 18, 27, 36])
  expect(best.add(on(4), [50, 60, 70, 80])).toBeNull()
})

it('compares the time spent in each section, then the whole road', () => {
  expect(compareSections([10, 25, 30, 40], [12, 20, 30, 42])).toEqual([
    { name: 'First quarter', time: 10, best: 12 },
    { name: 'Second quarter', time: 15, best: 8 },
    { name: 'Third quarter', time: 5, best: 10 },
    { name: 'Last quarter', time: 10, best: 12 },
    { name: 'Whole road', time: 40, best: 42 }
  ])
  expect(compareSections([10, 25, 30, 40], null)[0]).toEqual({ name: 'First quarter', time: 10, best: null })
})

it('starts from saved times and reports every new best', () => {
  const saved: BestTimes[] = []
  const best = createBestDrives({ [on(3)]: [10, 20, 30, 40] }, b => saved.push(b))
  expect(best.add(on(3), [11, 22, 33, 44])).toEqual([10, 20, 30, 40])
  expect(saved).toEqual([])
  best.add(on(3), [9, 18, 27, 36])
  expect(saved).toEqual([{ [on(3)]: [9, 18, 27, 36] }])
})

it('two cars on one road have their own best times', () => {
  const best = createBestDrives()
  best.add(on(3), [10, 20, 30, 40])
  expect(best.add(on(3, 'track'), [8, 16, 24, 32])).toBeNull()
  expect(best.add(on(3), [11, 22, 33, 44])).toEqual([10, 20, 30, 40])
})

it('keeps the best drift score for each road and car, and skips drives without one', () => {
  const saved: Record<string, number>[] = []
  const best = createBestDrifts({ [on(3)]: 500 }, b => saved.push(b))
  expect(best.add(on(3), 400)).toBe(500)
  expect(best.add(on(4), 0)).toBeNull()
  expect(saved).toEqual([])
  expect(best.add(on(3), 700)).toBe(500)
  expect(saved).toEqual([{ [on(3)]: 700 }])
})

it('says how the drift score compares', () => {
  expect(driftLine(0, null)).toBeNull()
  expect(driftLine(1240, null)).toBe('Drift score 1,240.')
  expect(driftLine(1240, 900)).toBe('New best drift score, 1,240. Before it was 900.')
  expect(driftLine(900, 1240)).toBe('Drift score 900. Your best is 1,240.')
})
