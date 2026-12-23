import { expect, it } from 'vitest'
import { compareSections, createBestDrives } from '../../src/ui/bestDrives'

it('returns the best earlier drive on the same road, and keeps the fastest', () => {
  const best = createBestDrives()
  expect(best.add(3, [10, 20, 30, 40])).toBeNull()
  expect(best.add(3, [11, 22, 33, 44])).toEqual([10, 20, 30, 40])
  expect(best.add(3, [9, 18, 27, 36])).toEqual([10, 20, 30, 40])
  expect(best.add(3, [9, 18, 27, 37])).toEqual([9, 18, 27, 36])
  expect(best.add(4, [50, 60, 70, 80])).toBeNull()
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
  const saved: Record<number, number[]>[] = []
  const best = createBestDrives({ 3: [10, 20, 30, 40] }, b => saved.push(b))
  expect(best.add(3, [11, 22, 33, 44])).toEqual([10, 20, 30, 40])
  expect(saved).toEqual([])
  best.add(3, [9, 18, 27, 36])
  expect(saved).toEqual([{ 3: [9, 18, 27, 36] }])
})
