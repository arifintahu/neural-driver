import { expect, it } from 'vitest'
import { createQualityPicker, type Quality } from '../../src/view/quality'

/** Runs frames of one length and lists every change with the time it happened. */
function run(picker: ReturnType<typeof createQualityPicker>, frame: number, seconds: number) {
  const changes: { at: number; to: Quality }[] = []
  for (let t = 0; t < seconds; t += frame) {
    const to = picker.frame(frame)
    if (to) changes.push({ at: t, to })
  }
  return changes
}

it('goes down when frames are slow, and waits 5 seconds before the next change', () => {
  const picker = createQualityPicker('high')
  const changes = run(picker, 0.03, 20)
  expect(changes.map(c => c.to)).toEqual(['medium', 'low'])
  expect(changes[0].at).toBeLessThan(2.5)
  expect(changes[1].at - changes[0].at).toBeGreaterThanOrEqual(5)
})

it('goes up once on a smooth 60 Hz screen', () => {
  const picker = createQualityPicker('medium')
  const changes = run(picker, 1 / 60, 60)
  expect(changes.map(c => c.to)).toEqual(['high'])
  expect(changes[0].at).toBeGreaterThan(9.5)
})

it('does not swing back up after high turned out too slow', () => {
  const picker = createQualityPicker('medium')
  run(picker, 1 / 60, 12)
  expect(run(picker, 0.03, 7).map(c => c.to)).toEqual(['medium'])
  expect(run(picker, 1 / 60, 60)).toEqual([])
})

it('ignores a single long pause', () => {
  const picker = createQualityPicker('medium')
  expect(picker.frame(3)).toBeNull()
  expect(run(picker, 1 / 60, 5)).toEqual([])
})
