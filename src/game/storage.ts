// Keeps the AI, the taught drives, the best times and the settings in the browser. Nothing here throws:
// when the browser cannot save, the game goes on and says so.

import { isRecording, type Recording } from '../core/recording'
import { ROUTE_TYPES, type RouteType } from '../core/route'
import { readStudent, type Student } from '../core/student'
import { bestKey, FIRST_CHOICE, readChoice, type Choice } from './choice'

/** The best sections, by `bestKey`. */
export type BestTimes = Record<string, number[]>
/** The best drift score, by `bestKey`. */
export type BestDrifts = Record<string, number>
export type Loaded = {
  /** One AI for each kind of road. */
  students: Partial<Record<RouteType, Student>>
  lastTrained: RouteType | null
  /** The newest last. */
  drives: Recording[]
  best: BestTimes
  drift: BestDrifts
  choice: Choice | null
  help: boolean
  sound: boolean
  /** Drives in the view from the driver's seat. */
  cockpit: boolean
  problem: 'none' | 'unavailable' | 'damaged' | 'otherTab'
}
/** `otherTab`: another tab has saved a newer AI, so this one was not saved. */
export type Saved = 'saved' | 'failed' | 'otherTab'
/** The other save functions return false when it could not be saved. */
export type Storage = {
  load(): Promise<Loaded>
  /** `trained`: this is the AI that a new kind of road starts from. */
  saveStudent(s: Student, trained?: boolean): Promise<Saved>
  addDrive(r: Recording): Promise<boolean>
  saveBest(best: BestTimes): Promise<boolean>
  saveDrift(drift: BestDrifts): Promise<boolean>
  saveHelp(on: boolean): Promise<boolean>
  saveSound(on: boolean): Promise<boolean>
  saveCockpit(on: boolean): Promise<boolean>
  saveChoice(c: Choice): Promise<boolean>
}

/** For each kind of road. */
export const KEPT_DRIVES = 10
const LONGEST_WAIT = 1000
const EMPTY = { students: {}, lastTrained: null, drives: [], best: {}, drift: {}, choice: null, help: true, sound: true, cockpit: false }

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
  /** How often the AI had been saved when this tab last read or saved it. */
  let seen = 0
  /** False when there may be an AI that could not be read. It must not be overwritten. */
  let readable = true
  const get = (key: string) => run<unknown>('values', 'readonly', s => s.get(key))

  return {
    async load() {
      try {
        // The number comes first: if another tab saves in between, this tab notices when it saves.
        const [revision, old, saved, lastTrained, best, drift, choice, help, sound, cockpit, drives] = await Promise.all([
          // Before there were other kinds of road, the coast AI was saved as `student`.
          get('revision'), get('student'), Promise.all(ROUTE_TYPES.map(type => get(`student:${type}`))),
          ...['lastTrained', 'best', 'drift', 'choice', 'help', 'sound', 'cockpit'].map(key => get(key).catch(() => null)),
          run<unknown[]>('drives', 'readonly', s => s.getAll()).catch(() => [])
        ])
        seen = Number(revision ?? 0)
        readable = true
        const students: Loaded['students'] = {}
        let damaged = false
        ROUTE_TYPES.forEach((type, i) => {
          const found = saved[i] ?? (type === 'coast' ? old : undefined), student = readStudent(found)
          if (student?.route === type) students[type] = student
          else if (found !== undefined) damaged = true
        })
        return {
          students,
          lastTrained: ROUTE_TYPES.find(type => type === lastTrained) ?? null,
          drives: ((drives ?? []) as unknown[]).filter(isRecording),
          best: bestTimes(best),
          drift: bestDrifts(drift),
          choice: readChoice(choice),
          help: help !== false,
          sound: sound !== false,
          cockpit: cockpit === true,
          problem: damaged ? 'damaged' : 'none'
        }
      } catch {
        readable = false
        return { ...EMPTY, problem: 'unavailable' }
      }
    },
    async saveStudent(student, trained = false) {
      if (!readable) return 'failed'
      const before = seen
      let newer = false
      const done = await saved(run('values', 'readwrite', s => {
        const revision = s.get('revision')
        revision.onsuccess = () => {
          newer = (revision.result ?? 0) !== seen
          if (newer) return
          try {
            s.put(student, `student:${student.route}`)
            if (trained) s.put(student.route, 'lastTrained')
            s.put(++seen, 'revision')
          } catch {
            s.transaction.abort()
          }
        }
      }))
      if (!done) seen = before
      return !done ? 'failed' : newer ? 'otherTab' : 'saved'
    },
    saveBest: best => saved(run('values', 'readwrite', s => {
      const stored = s.get('best')
      stored.onsuccess = () => { s.put(faster(bestTimes(stored.result), best), 'best') }
    })),
    saveDrift: drift => saved(run('values', 'readwrite', s => {
      const stored = s.get('drift')
      stored.onsuccess = () => {
        const all = bestDrifts(stored.result)
        for (const [key, score] of Object.entries(drift)) all[key] = Math.max(all[key] ?? 0, score)
        s.put(all, 'drift')
      }
    })),
    saveHelp: on => put('help', on),
    saveSound: on => put('sound', on),
    saveCockpit: on => put('cockpit', on),
    saveChoice: c => put('choice', c),
    addDrive: r => saved(run('drives', 'readwrite', s => {
      s.add(r)
      // One at a time, from the newest, because the drives are large.
      const newest = s.openCursor(null, 'prev')
      let kept = 0
      newest.onsuccess = () => {
        const cursor = newest.result
        if (!cursor) return
        if (cursor.value?.route?.type === r.route.type && ++kept > KEPT_DRIVES) cursor.delete()
        cursor.continue()
      }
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

/** Another tab may have saved times as well, so the faster one stays. */
function faster(a: BestTimes, b: BestTimes): BestTimes {
  const all = { ...a }
  for (const [key, list] of Object.entries(b)) if (!(all[key]?.[3] < list[3])) all[key] = list
  return all
}

function bestDrifts(x: unknown): BestDrifts {
  return typeof x === 'object' && x !== null ? Object.fromEntries(Object.entries(x).filter(([, score]) => Number.isFinite(score))) : {}
}

function bestTimes(x: unknown): BestTimes {
  if (typeof x !== 'object' || x === null) return {}
  const usable = Object.entries(x).filter(([, list]) =>
    Array.isArray(list) && list.length === 4 && list.every(Number.isFinite))
  // Phase 2 only knew one kind of road and one car, and saved the times by seed.
  const isSeed = (key: string) => /^\d+$/.test(key)
  const seeds = usable.filter(([key]) => isSeed(key)).map(([seed, list]) =>
    [bestKey({ ...FIRST_CHOICE, route: { ...FIRST_CHOICE.route, seed: +seed } }), list])
  return faster(Object.fromEntries(seeds), Object.fromEntries(usable.filter(([key]) => !isSeed(key))))
}
