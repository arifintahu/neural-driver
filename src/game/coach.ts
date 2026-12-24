// Looks after the player's AIs, one for each kind of road: teaching, practice, saving and replacing them.

import { rng } from '../core/math'
import type { Recording } from '../core/recording'
import { ROUTE_TYPES, type RouteType } from '../core/route'
import { createStudent, raceWon, type Student } from '../core/student'
import type { PracticeClient } from '../practice/client'
import type { FromWorker, Speed } from '../practice/messages'
import type { Drivers } from './game'
import { FIRST_CHOICE, setupOf, type Choice } from './choice'
import { readyMadeFor, type ReadyMade } from './readyMade'
import { KEPT_DRIVES, type Loaded, type Saved, type Storage } from './storage'

type Stage = Extract<FromWorker, { kind: 'stage' }>['stage']
type Options = {
  loaded: Loaded
  storage: Pick<Storage, 'saveStudent' | 'addDrive'>
  client: PracticeClient
  random?: () => number
}

export type Coach = ReturnType<typeof createCoach>

export function createCoach({ loaded, storage, client, random = Math.random }: Options) {
  const seed = () => Math.floor(random() * 2 ** 31)
  const students = { ...loaded.students }
  let lastTrained = loaded.lastTrained, type: RouteType = (loaded.choice ?? FIRST_CHOICE).route.type
  let drives = loaded.drives, problem = loaded.problem
  let readyMade: ReadyMade | null = null
  let stage: Stage | null = null, failed = false, speed: Speed = 16
  const latest = () => students[lastTrained ?? ROUTE_TYPES.find(t => students[t]?.bestExam) ?? type] ?? null
  /** A new kind of road starts from what the AI learned last on another one. */
  const newStudent = () => createStudent(rng(seed()), type, latest()?.best)
  /** The AI for `type`. It is only kept in `students` once it has learned something. */
  let student = students[type] ?? newStudent()

  const ofType = (t = type) => drives.filter(d => d.route.type === t).slice(-KEPT_DRIVES)
  /** Kinds of road with a new drive that was not copied yet. */
  const toCopy = new Set<RouteType>()
  /** An AI that has learned nothing starts with copying, also when the page was closed too early the last time. */
  const copyFirst = () => ofType().length > 0 && (toCopy.has(type) || student.bestExam === null)
  const listeners = new Set<() => void>()
  const changed = () => listeners.forEach(fn => fn())

  const check = async (saving: Promise<boolean | Saved>) => {
    const result = await saving
    if (result === true || result === 'saved') return
    const next = result === 'otherTab' ? 'otherTab' : 'unavailable'
    if (problem === next) return
    problem = next
    changed()
  }
  const keep = (next: Student, trained = false) => {
    students[next.route] = next
    if (next.route === type) student = next
    if (trained) lastTrained = next.route
    void check(storage.saveStudent(next, trained))
    changed()
  }

  client.onMessage(m => {
    if (m.kind === 'stage') stage = m.stage
    else if (m.kind === 'failed') {
      console.error('Practice stopped:', m.message)
      failed = true
    } else if (m.kind === 'report') {
      if (m.student.route !== type) return
      if (m.copied) toCopy.delete(type)
      return keep(m.student, true)
    } else return
    changed()
  })

  const coach = {
    /** Everything below is about this kind of road. */
    select(next: RouteType) {
      if (next === type) return
      client.stop()
      type = next
      student = students[type] ?? newStudent()
      stage = null
      failed = false
      changed()
    },
    student: () => student,
    /** The AI for another kind of road, or null when there is none yet. */
    studentOf: (t: RouteType): Student | null => students[t] ?? null,
    /** The AI that practised last, on any kind of road. */
    latest,
    stage: () => stage,
    failed: () => failed,
    problem: () => problem,
    speed: () => speed,
    readyMade: () => readyMade,
    canPractise: () => ofType().length > 0 || student.bestExam !== null,
    drivers: (c: Choice): Drivers => ({
      mine: student.best, sensors: c.sensors, mineCanFinish: student.bestExam?.full?.finished ?? false,
      readyMade: readyMadeFor(readyMade, c)?.student ?? null
    }),

    teach(drive: Recording, c: Choice) {
      drives = [...drives, drive]
      drives = ROUTE_TYPES.flatMap(t => ofType(t))
      toCopy.add(drive.route.type)
      void check(storage.addDrive(drive))
      coach.practise(c)
    },
    practise(c: Choice) {
      coach.select(c.route.type)
      stage = null
      failed = false
      client.start({ kind: 'start', student, drives: ofType(), own: c.route, setup: setupOf(c), teach: copyFirst(), speed, seed: seed() })
      changed()
    },
    setSpeed(s: Speed) {
      speed = s
      client.setSpeed(s)
      changed()
    },
    stop: () => client.stop(),
    replace(next: Student) {
      client.stop()
      toCopy.delete(next.route)
      keep(next)
    },
    /** The player lost a race against this AI. */
    lostRace() {
      if (!student.milestones.some(m => m.kind === 'fasterThanYou')) keep(raceWon(student))
    },
    setReadyMade(r: ReadyMade | null) {
      readyMade = r
      changed()
    },
    subscribe(fn: () => void) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    }
  }
  return coach
}
