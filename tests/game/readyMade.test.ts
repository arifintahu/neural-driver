import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { runFull } from '../../src/core/exam'
import { createPilot } from '../../src/core/pilot'
import { readStudent } from '../../src/core/student'
import { loadReadyMade, RELEASE_SEEDS, shouldRelease, type ManifestEntry } from '../../src/game/readyMade'
import { DEFAULT_SENSORS } from '../../src/core/sensors'

const entry = (finishRate: number, medianTime: number): ManifestEntry =>
  ({ route: 'coast', version: 1, date: '2026-12-23', file: 'coast.json', finishRate, noCrashRate: 0.5, medianTime })

/** Serves the real files, or what `over` puts in their place. */
const serve = (over: Record<string, string | null> = {}) => (async (url: string) => {
  const name = url.split('/').pop()!
  const text = name in over ? over[name] : readFileSync(`public/drivers/${name}`, 'utf8')
  return { ok: text !== null, json: async () => JSON.parse(text!), text: async () => text! }
}) as unknown as typeof fetch

describe('release rule', () => {
  it.each([
    ['as reliable and faster', entry(0.9, 190), entry(0.9, 200), true],
    ['as reliable and slower', entry(0.9, 210), entry(0.9, 200), false],
    ['more reliable and slower', entry(1, 210), entry(0.9, 200), true],
    ['less reliable and faster', entry(0.8, 190), entry(0.9, 200), false],
    ['nothing released yet', entry(0.8, 190), null, true]
  ])('%s', (_, next, current, wanted) => {
    expect(shouldRelease(next, current)).toBe(wanted)
  })
})

describe('loading', () => {
  it('brings the shipped driver and its entry', async () => {
    const loaded = await loadReadyMade(serve())
    expect(readStudent(loaded!.student)).toEqual(loaded!.student)
    expect(loaded!.student.copiedFrom).toBe(loaded!.entry.version)
    expect(loaded!.student.bestExam!.full!.finished).toBe(true)
  })

  it('a missing or broken file gives null', async () => {
    const damage: Record<string, string | null>[] = [
      { 'manifest.json': null }, { 'manifest.json': 'nope' }, { 'manifest.json': '[]' }, { 'manifest.json': '{}' },
      { 'coast.json': null }, { 'coast.json': '{}' }
    ]
    for (const over of damage) expect(await loadReadyMade(serve(over)), JSON.stringify(over)).toBeNull()
    expect(await loadReadyMade((() => Promise.reject(new Error('offline'))) as typeof fetch)).toBeNull()
  })
})

it('the shipped driver is as good as its manifest says', async () => {
  const { student, entry } = (await loadReadyMade(serve()))!
  expect(entry.finishRate).toBe(1)
  for (const seed of RELEASE_SEEDS.slice(0, 4)) {
    const run = runFull(createPilot(student.best, DEFAULT_SENSORS), { type: 'coast', seed, weather: 'clear', obstacles: 'some' }, CROSSOVER)
    expect(run.finished, `road ${seed}`).toBe(true)
  }
}, 30000)
