import { IDBFactory, IDBObjectStore } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { rng } from '../../src/core/math'
import type { Recording } from '../../src/core/recording'
import { createStudent } from '../../src/core/student'
import { openStorage } from '../../src/game/storage'

let factory: IDBFactory
beforeEach(() => { factory = new IDBFactory() })
const student = createStudent(rng(1))

const drive = (seed: number): Recording => ({
  version: 1, route: { type: 'coast', seed, weather: 'clear', obstacles: 'some' }, car: 'crossover',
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
  expect(await (await openStorage(factory)).load()).toEqual({ student: null, drives: [], best: {}, help: true, problem: 'none' })
})

it('a reload keeps the AI, drives, best times and help', async () => {
  const before = await openStorage(factory)
  expect(await before.saveStudent(student)).toBe('saved')
  expect(await before.addDrive(drive(1))).toBe(true)
  expect(await before.saveBest({ 3: [10, 20, 30, 40] })).toBe(true)
  expect(await before.saveHelp(false)).toBe(true)
  expect(await (await openStorage(factory)).load())
    .toEqual({ student, drives: [drive(1)], best: { 3: [10, 20, 30, 40] }, help: false, problem: 'none' })
})

it('keeps the newest 20 drives', async () => {
  const storage = await openStorage(factory)
  for (let k = 1; k <= 23; k++) await storage.addDrive(drive(k))
  const { drives } = await storage.load()
  expect(drives.map(d => d.route.seed)).toEqual(Array.from({ length: 20 }, (_, i) => i + 4))
})

it('starts new and says so when the saved AI is damaged', async () => {
  const nan = structuredClone(student)
  nan.best.policy[0][0] = NaN
  const missing = { ...student, scores: undefined }
  await (await openStorage(factory)).addDrive(drive(1))
  for (const damaged of [nan, missing, { ...student, version: 2 }, 'text']) {
    await write('values', damaged, 'student')
    const loaded = await (await openStorage(factory)).load()
    expect(loaded.student).toBeNull()
    expect(loaded.problem).toBe('damaged')
    expect(loaded.drives).toHaveLength(1)
  }
})

it('leaves out damaged drives and best times', async () => {
  const storage = await openStorage(factory)
  await storage.addDrive(drive(1))
  await write('drives', { ...drive(2), count: 5 })
  await write('values', { 3: [1, 2], 4: [1, 2, 3, 4], 5: 'x' }, 'best')
  const loaded = await storage.load()
  expect(loaded.drives.map(d => d.route.seed)).toEqual([1])
  expect(loaded.best).toEqual({ 4: [1, 2, 3, 4] })
})

it('works without IndexedDB', async () => {
  const blocked = { open() { throw new Error('blocked') } } as unknown as IDBFactory
  for (const f of [blocked, undefined]) {
    const storage = await openStorage(f)
    expect(await storage.saveStudent(student)).toBe('failed')
    expect(await storage.addDrive(drive(1))).toBe(false)
    expect(await storage.load()).toMatchObject({ student: null, drives: [], problem: 'unavailable' })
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
  expect((await reloaded.load()).student!.lessons).toBe(50)
  expect(await reloaded.saveStudent({ ...student, lessons: 51 })).toBe('saved')
})

it('two tabs keep the faster time on each road', async () => {
  const a = await openStorage(factory), b = await openStorage(factory)
  await a.saveBest({ 1: [1, 2, 3, 40], 2: [1, 2, 3, 40] })
  await b.saveBest({ 1: [1, 2, 3, 50], 2: [1, 2, 3, 30], 3: [1, 2, 3, 60] })
  expect((await a.load()).best).toEqual({ 1: [1, 2, 3, 40], 2: [1, 2, 3, 30], 3: [1, 2, 3, 60] })
})

describe('when reading fails', () => {
  afterEach(() => { vi.restoreAllMocks() })

  it('unreadable drives do not cost the AI', async () => {
    await (await openStorage(factory)).saveStudent(student)
    const storage = await openStorage(factory)
    vi.spyOn(IDBObjectStore.prototype, 'getAll').mockImplementation(() => { throw new Error('broken') })
    expect(await storage.load()).toMatchObject({ student, drives: [], problem: 'none' })
  })

  it('an AI that could not be read is not overwritten', async () => {
    await (await openStorage(factory)).saveStudent({ ...student, lessons: 50 })
    const storage = await openStorage(factory), get = IDBObjectStore.prototype.get
    vi.spyOn(IDBObjectStore.prototype, 'get').mockImplementation(function (this: IDBObjectStore, key) {
      if (key === 'student') throw new Error('broken')
      return get.call(this, key)
    })
    expect(await storage.load()).toMatchObject({ student: null, problem: 'unavailable' })
    vi.restoreAllMocks()
    expect(await storage.saveStudent(student)).toBe('failed')
    expect((await (await openStorage(factory)).load()).student!.lessons).toBe(50)
  })
})
