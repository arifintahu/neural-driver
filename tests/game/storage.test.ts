import { IDBFactory, IDBObjectStore } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { rng } from '../../src/core/math'
import type { Recording } from '../../src/core/recording'
import type { RouteType } from '../../src/core/route'
import { DEFAULT_SENSORS } from '../../src/core/sensors'
import { createStudent } from '../../src/core/student'
import { bestKey, type Choice } from '../../src/game/choice'
import { openStorage } from '../../src/game/storage'

let factory: IDBFactory
beforeEach(() => { factory = new IDBFactory() })
const student = createStudent(rng(1), 'coast'), snow = createStudent(rng(2), 'snow')
const choice: Choice = { car: 'suv', route: { type: 'snow', seed: 12, weather: 'fog', obstacles: 'lots' }, sensors: { ...DEFAULT_SENSORS, close: true } }
const on = (seed: number) => bestKey({ car: 'crossover', route: { type: 'coast', seed, weather: 'clear', obstacles: 'some' } })

const drive = (seed: number, type: RouteType = 'coast'): Recording => ({
  version: 1, route: { type, seed, weather: 'clear', obstacles: 'some' }, car: 'crossover',
  count: 2, inputs: new Float32Array(70).fill(0.5), actions: new Float32Array(4).fill(0.25)
})

/** Writes straight into the database, as a damaged or future version of the game might. */
async function write(store: string, value: unknown, key?: string) {
  await openStorage(factory)
  await new Promise<void>((done, fail) => {
    const open = factory.open('neural-driver')
    open.onsuccess = () => {
      const tx = open.result.transaction(store, 'readwrite')
      tx.objectStore(store).put(value, key)
      tx.oncomplete = () => { open.result.close(); done() }
      tx.onerror = () => fail(tx.error)
    }
  })
}

it('has nothing to load the first time', async () => {
  expect(await (await openStorage(factory)).load()).toEqual({ students: {}, lastTrained: null, drives: [], best: {}, drift: {}, choice: null, help: true, sound: true, cockpit: false, problem: 'none' })
})

it('a reload keeps the AI, drives, best times, help, sound and view', async () => {
  const before = await openStorage(factory)
  expect(await before.saveStudent(student)).toBe('saved')
  expect(await before.addDrive(drive(1))).toBe(true)
  expect(await before.saveBest({ [on(3)]: [10, 20, 30, 40] })).toBe(true)
  expect(await before.saveDrift({ [on(3)]: 900 })).toBe(true)
  expect(await before.saveHelp(false)).toBe(true)
  expect(await before.saveSound(false)).toBe(true)
  expect(await before.saveCockpit(true)).toBe(true)
  expect(await before.saveChoice(choice)).toBe(true)
  expect(await (await openStorage(factory)).load())
    .toEqual({
      students: { coast: student }, lastTrained: null, drives: [drive(1)], best: { [on(3)]: [10, 20, 30, 40] }, drift: { [on(3)]: 900 }, choice, help: false, sound: false, cockpit: true, problem: 'none'
    })
})

it('an 11th snow drive removes the oldest snow drive and no coast drive', async () => {
  const storage = await openStorage(factory)
  await storage.addDrive(drive(100))
  for (let k = 1; k <= 11; k++) await storage.addDrive(drive(k, 'snow'))
  const { drives } = await storage.load()
  expect(drives.map(d => d.route.seed)).toEqual([100, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
})

it('finds the AI, drives and best times saved by phase 2', async () => {
  await write('values', student, 'student')
  await write('values', 4, 'revision')
  await write('values', { 3: [10, 20, 30, 40] }, 'best')
  await write('drives', drive(1))
  const storage = await openStorage(factory)
  expect(await storage.load()).toMatchObject({
    students: { coast: student }, drives: [drive(1)], best: { 'coast/3/clear/some/crossover': [10, 20, 30, 40] }, problem: 'none'
  })
  // From now on the newer one counts, and faster times still replace the old ones.
  expect(await storage.saveStudent({ ...student, lessons: 9 })).toBe('saved')
  await storage.saveBest({ [on(3)]: [9, 18, 27, 36] })
  const later = await (await openStorage(factory)).load()
  expect(later.students.coast!.lessons).toBe(9)
  expect(later.best).toEqual({ [on(3)]: [9, 18, 27, 36] })
})

it('finds an AI saved by phase 3, and does not call it damaged', async () => {
  const setup = { type: 'coast', weather: 'clear', obstacles: 'some', car: 'suv', sensors: 'all' }
  await write('values', { ...student, setup }, 'student:coast')
  const { students, problem } = await (await openStorage(factory)).load()
  expect(problem).toBe('none')
  expect(students.coast!.setup).toEqual({ ...setup, sensors: { lidar: true, camera: true, radar: true, close: false } })
})

it('saving the snow AI leaves the coast AI alone, and remembers which one was trained last', async () => {
  const storage = await openStorage(factory)
  await storage.saveStudent(student, true)
  await storage.saveStudent(snow)
  expect(await (await openStorage(factory)).load()).toMatchObject({ students: { coast: student, snow }, lastTrained: 'coast' })
  await storage.saveStudent(snow, true)
  expect((await storage.load()).lastTrained).toBe('snow')
})

it('one damaged AI does not remove the others', async () => {
  await (await openStorage(factory)).saveStudent(student)
  // A coast AI under the wrong name counts as damaged as well.
  for (const damaged of ['text', student]) {
    await write('values', damaged, 'student:snow')
    const loaded = await (await openStorage(factory)).load()
    expect(loaded.students).toEqual({ coast: student })
    expect(loaded.problem).toBe('damaged')
  }
})

it('leaves out a choice that does not exist', async () => {
  await write('values', { ...choice, car: 'tank' }, 'choice')
  expect((await (await openStorage(factory)).load()).choice).toBeNull()
})

it('starts new and says so when the saved AI is damaged', async () => {
  const nan = structuredClone(student)
  nan.best.policy[0][0] = NaN
  const missing = { ...student, scores: undefined }
  await (await openStorage(factory)).addDrive(drive(1))
  for (const damaged of [nan, missing, { ...student, version: 2 }, 'text']) {
    await write('values', damaged, 'student')
    const loaded = await (await openStorage(factory)).load()
    expect(loaded.students).toEqual({})
    expect(loaded.problem).toBe('damaged')
    expect(loaded.drives).toHaveLength(1)
  }
})

it('leaves out damaged drives and best times', async () => {
  const storage = await openStorage(factory)
  await storage.addDrive(drive(1))
  await write('drives', { ...drive(2), count: 5 })
  await write('values', { [on(3)]: [1, 2], [on(4)]: [1, 2, 3, 4], [on(5)]: 'x' }, 'best')
  const loaded = await storage.load()
  expect(loaded.drives.map(d => d.route.seed)).toEqual([1])
  expect(loaded.best).toEqual({ [on(4)]: [1, 2, 3, 4] })
})

it('works without IndexedDB', async () => {
  const blocked = { open() { throw new Error('blocked') } } as unknown as IDBFactory
  for (const f of [blocked, undefined]) {
    const storage = await openStorage(f)
    expect(await storage.saveStudent(student)).toBe('failed')
    expect(await storage.addDrive(drive(1))).toBe(false)
    expect(await storage.load()).toMatchObject({ students: {}, drives: [], problem: 'unavailable' })
  }
})

it('does not wait for ever for a browser that never answers', async () => {
  vi.useFakeTimers()
  const opening = openStorage({ open: () => ({}) } as unknown as IDBFactory)
  await vi.advanceTimersByTimeAsync(1000)
  expect((await (await opening).load()).problem).toBe('unavailable')
  vi.useRealTimers()
})

it('a failed write returns false', async () => {
  const storage = await openStorage(factory)
  // A function cannot be stored, which fails like a full disk does.
  expect(await storage.saveStudent({ ...student, lessons: (() => 1) as never })).toBe('failed')
  expect(await storage.saveStudent(student)).toBe('saved')
})

it('an older tab does not overwrite the AI of a newer one', async () => {
  const older = await openStorage(factory), newer = await openStorage(factory)
  for (const tab of [older, newer]) await tab.load()
  const trained = { ...student, lessons: 50 }
  expect(await Promise.all([newer.saveStudent({ ...student, lessons: 49 }), newer.saveStudent(trained)])).toEqual(['saved', 'saved'])
  expect(await older.saveStudent({ ...student, lessons: 2 })).toBe('otherTab')
  const reloaded = await openStorage(factory)
  expect((await reloaded.load()).students.coast!.lessons).toBe(50)
  expect(await reloaded.saveStudent({ ...student, lessons: 51 })).toBe('saved')
})

it('two tabs keep the faster time on each road', async () => {
  const a = await openStorage(factory), b = await openStorage(factory)
  await a.saveBest({ [on(1)]: [1, 2, 3, 40], [on(2)]: [1, 2, 3, 40] })
  await b.saveBest({ [on(1)]: [1, 2, 3, 50], [on(2)]: [1, 2, 3, 30], [on(3)]: [1, 2, 3, 60] })
  expect((await a.load()).best).toEqual({ [on(1)]: [1, 2, 3, 40], [on(2)]: [1, 2, 3, 30], [on(3)]: [1, 2, 3, 60] })
})

it('two tabs keep the higher drift score, and damaged ones are left out', async () => {
  const storage = await openStorage(factory)
  await write('values', { [on(1)]: 500, [on(2)]: 'x', [on(3)]: NaN, [on(4)]: 200 }, 'drift')
  expect((await storage.load()).drift).toEqual({ [on(1)]: 500, [on(4)]: 200 })
  await storage.saveDrift({ [on(1)]: 400, [on(4)]: 300 })
  expect((await storage.load()).drift).toEqual({ [on(1)]: 500, [on(4)]: 300 })
})

describe('when reading fails', () => {
  afterEach(() => { vi.restoreAllMocks() })

  it('unreadable drives do not cost the AI', async () => {
    await (await openStorage(factory)).saveStudent(student)
    const storage = await openStorage(factory)
    vi.spyOn(IDBObjectStore.prototype, 'getAll').mockImplementation(() => { throw new Error('broken') })
    expect(await storage.load()).toMatchObject({ students: { coast: student }, drives: [], problem: 'none' })
  })

  it('an AI that could not be read is not overwritten', async () => {
    await (await openStorage(factory)).saveStudent({ ...student, lessons: 50 })
    const storage = await openStorage(factory), get = IDBObjectStore.prototype.get
    vi.spyOn(IDBObjectStore.prototype, 'get').mockImplementation(function (this: IDBObjectStore, key) {
      if (key === 'student:coast') throw new Error('broken')
      return get.call(this, key)
    })
    expect(await storage.load()).toMatchObject({ students: {}, problem: 'unavailable' })
    vi.restoreAllMocks()
    expect(await storage.saveStudent(student)).toBe('failed')
    expect((await (await openStorage(factory)).load()).students.coast!.lessons).toBe(50)
  })
})
