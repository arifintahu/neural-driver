import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CARS } from '../../src/core/cars'
import { runFull } from '../../src/core/exam'
import { rng } from '../../src/core/math'
import { createPilot } from '../../src/core/pilot'
import { ROUTE_TYPES, type RouteType } from '../../src/core/route'
import { DEFAULT_SENSORS } from '../../src/core/sensors'
import { createStudent } from '../../src/core/student'
import { exportAi } from '../../src/game/aiFile'
import { FIRST_CHOICE } from '../../src/game/choice'
import {
  loadReadyMades, readyMadeFor, releaseRuns, shouldRelease, type ManifestEntry, type Measured, type ReadyMade
} from '../../src/game/readyMade'

const measured = (finishRate: number, medianTime: number): Measured => ({ finishRate, cleanRate: 0.5, medianTime })
const entry = (route: RouteType, over: object = {}): ManifestEntry =>
  ({ route, version: 1, date: '2026-12-24', file: `${route}.json`, previous: null, ...measured(1, 200), ...over })
const files = (): Record<string, string> => ({
  'manifest.json': JSON.stringify(ROUTE_TYPES.map(t => entry(t))),
  ...Object.fromEntries(ROUTE_TYPES.map((t, i) => [`${t}.json`, exportAi(createStudent(rng(i), t), 5)]))
})
/** Serves `files`, with `over` in their place. Null is a missing file. */
const serve = (over: Record<string, string | null> = {}) => (async (url: string) => {
  const text = { ...files(), ...over }[url.split('/').pop()!] ?? null
  return { ok: text !== null, json: async () => JSON.parse(text!), text: async () => text! }
}) as unknown as typeof fetch

describe('release rule', () => {
  it.each([
    ['as reliable and faster', measured(0.9, 190), measured(0.9, 200), true],
    ['as reliable and slower', measured(0.9, 210), measured(0.9, 200), false],
    ['more reliable and slower', measured(1, 210), measured(0.9, 200), true],
    ['less reliable and faster', measured(0.8, 190), measured(0.9, 200), false],
    ['nothing released yet', measured(0.8, 190), null, true]
  ])('%s', (_, next, current, wanted) => {
    expect(shouldRelease(next, current)).toBe(wanted)
  })

  it('has 80 runs, 4 for each car in each weather', () => {
    const runs = releaseRuns('snow'), count = new Map<string, number>()
    expect(runs).toHaveLength(80)
    for (const { spec, car } of runs) {
      expect(spec.type).toBe('snow')
      const key = `${spec.weather} ${car.id}`
      count.set(key, (count.get(key) ?? 0) + 1)
    }
    expect(count.size).toBe(4 * CARS.length)
    expect(new Set(count.values())).toEqual(new Set([4]))
    expect(new Set(runs.map(r => r.spec.obstacles))).toEqual(new Set(['some', 'lots']))
  })
})

describe('loading', () => {
  const types = async (over?: Record<string, string | null>) => Object.keys(await loadReadyMades(serve(over)))

  it('brings every driver with its entry', async () => {
    const all = await loadReadyMades(serve())
    for (const type of ROUTE_TYPES) expect([all[type]!.entry.route, all[type]!.student.route]).toEqual([type, type])
  })

  it('one missing or broken file leaves the other drivers', async () => {
    const others = ['coast', 'circuit', 'forest']
    for (const snow of [null, '{}', files()['coast.json']]) expect(await types({ 'snow.json': snow })).toEqual(others)
  })

  it('leaves out entries it does not understand', async () => {
    const old = { route: 'coast', version: 2, date: '2026-12-23', file: 'coast.json', finishRate: 1, noCrashRate: 0.4, medianTime: 196.8 }
    const manifest = [old, entry('moon' as RouteType), null, entry('snow')]
    expect(await types({ 'manifest.json': JSON.stringify(manifest) })).toEqual(['snow'])
  })

  it('has no drivers when offline or without a manifest', async () => {
    for (const manifest of [null, 'nope', '{}', '[]']) expect(await types({ 'manifest.json': manifest })).toEqual([])
    expect(await loadReadyMades((() => Promise.reject(new Error('offline'))) as typeof fetch)).toEqual({})
  })
})

it('every car and weather gets the driver of its road, slow cars do not', () => {
  const coast = { entry: entry('coast') } as ReadyMade, all = { coast }, { route } = FIRST_CHOICE
  for (const car of CARS) {
    for (const weather of ['clear', 'rain', 'fog', 'night'] as const) {
      expect(readyMadeFor(all, { ...FIRST_CHOICE, car: car.id, route: { ...route, weather } })).toBe(coast)
    }
  }
  expect(readyMadeFor(all, { ...FIRST_CHOICE, route: { ...route, obstacles: 'traffic' } })).toBeNull()
  expect(readyMadeFor(all, { ...FIRST_CHOICE, route: { ...route, type: 'snow' } })).toBeNull()
})

describe('the files in public/drivers', () => {
  const all = loadReadyMades((async (url: string) => {
    const text = readFileSync(`public${url}`, 'utf8')
    return { ok: true, json: async () => JSON.parse(text), text: async () => text }
  }) as unknown as typeof fetch)

  it('there is a driver for every road', async () => {
    expect(Object.keys(await all)).toEqual(ROUTE_TYPES)
  })

  it.each(ROUTE_TYPES)('the %s driver finishes one road of its kind with every car', async type => {
    const pilot = createPilot((await all)[type]!.student.best, DEFAULT_SENSORS)
    for (const car of CARS) {
      expect(runFull(pilot, { type, seed: 7001, weather: 'clear', obstacles: 'some' }, car).finished, car.id).toBe(true)
    }
  })

  it('the previous version is measured the same way or null, and was worse', async () => {
    for (const { entry } of Object.values(await all)) {
      if (!entry.previous) continue
      expect(Object.keys(entry.previous).sort()).toEqual(['cleanRate', 'finishRate', 'medianTime', 'version'])
      expect(shouldRelease(entry, entry.previous)).toBe(true)
    }
  })
})
