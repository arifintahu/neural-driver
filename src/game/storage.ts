// Keeps the AI, the taught drives, the best times and the settings in the browser. Nothing here throws:
// when the browser cannot save, the game goes on and says so.

import { isRecording, type Recording } from '../core/recording'
import { isStudent, type Student } from '../core/student'

/** The best sections per road, by its seed. */
export type BestTimes = Record<number, number[]>
export type Loaded = {
  student: Student | null
  /** The newest last. */
  drives: Recording[]
  best: BestTimes
  help: boolean
  problem: 'none' | 'unavailable' | 'damaged'
}
/** The save functions return false when it could not be saved. */
export type Storage = {
  load(): Promise<Loaded>
  saveStudent(s: Student): Promise<boolean>
  addDrive(r: Recording): Promise<boolean>
  saveBest(best: BestTimes): Promise<boolean>
  saveHelp(on: boolean): Promise<boolean>
}

export const KEPT_DRIVES = 20
const LONGEST_WAIT = 1000
const EMPTY = { student: null, drives: [], best: {}, help: true }

export async function openStorage(factory: IDBFactory | undefined = globalThis.indexedDB): Promise<Storage> {
  const db = await open(factory).catch(() => null)

  /** Runs `use` in one transaction. Rejects when any part of it fails. */
  const run = <T>(store: string, mode: IDBTransactionMode, use: (s: IDBObjectStore) => IDBRequest<T> | void) =>
    new Promise<T | undefined>((done, fail) => {
      if (!db) throw new Error('Nothing can be saved in this browser.')
      const tx = db.transaction(store, mode)
      tx.onabort = tx.onerror = () => fail(tx.error)
      const request = use(tx.objectStore(store))
      tx.oncomplete = () => done(request?.result)
    })
  const saved = (work: Promise<unknown>) => work.then(() => true, () => false)
  const put = (key: string, value: unknown) => saved(run('values', 'readwrite', s => { s.put(value, key) }))
  const get = (key: string) => run<unknown>('values', 'readonly', s => s.get(key))

  return {
    async load() {
      try {
        const [student, best, help, drives] = await Promise.all([
          get('student'), get('best'), get('help'), run<unknown[]>('drives', 'readonly', s => s.getAll())
        ])
        const usable = student === undefined || isStudent(student)
        return {
          student: isStudent(student) ? student : null,
          drives: (drives ?? []).filter(isRecording),
          best: bestTimes(best),
          help: help !== false,
          problem: usable ? 'none' : 'damaged'
        }
      } catch {
        return { ...EMPTY, problem: 'unavailable' }
      }
    },
    saveStudent: s => put('student', s),
    saveBest: best => put('best', best),
    saveHelp: on => put('help', on),
    addDrive: r => saved(run('drives', 'readwrite', s => {
      s.add(r)
      const keys = s.getAllKeys()
      keys.onsuccess = () => keys.result.slice(0, -KEPT_DRIVES).forEach(key => s.delete(key))
    }))
  }
}

function open(factory: IDBFactory | undefined): Promise<IDBDatabase> {
  return new Promise((done, fail) => {
    if (!factory) throw new Error('This browser has no IndexedDB.')
    // Some browsers never answer, for example while another tab holds an old version.
    const timer = setTimeout(() => fail(new Error('The browser did not answer.')), LONGEST_WAIT)
    const request = factory.open('neural-driver', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('values')
      request.result.createObjectStore('drives', { autoIncrement: true })
    }
    request.onsuccess = () => {
      clearTimeout(timer)
      // Lets a newer version of the game in another tab upgrade the database.
      request.result.onversionchange = () => request.result.close()
      done(request.result)
    }
    request.onerror = () => {
      clearTimeout(timer)
      fail(request.error)
    }
  })
}

function bestTimes(x: unknown): BestTimes {
  if (typeof x !== 'object' || x === null) return {}
  return Object.fromEntries(Object.entries(x).filter(([, list]) =>
    Array.isArray(list) && list.length === 4 && list.every(Number.isFinite)))
}
