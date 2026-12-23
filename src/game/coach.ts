// Looks after the player's AI: teaching, practice, saving and replacing it.

import { rng } from '../core/math'
import type { Setup } from '../core/practice'
import type { Recording } from '../core/recording'
import type { RouteSpec } from '../core/route'
import { createStudent, raceWon, type Student } from '../core/student'
import type { PracticeClient } from '../practice/client'
import type { FromWorker, Speed } from '../practice/messages'
import type { Drivers } from './game'
import type { ReadyMade } from './readyMade'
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
  let student = loaded.student ?? createStudent(rng(seed()))
  let drives = loaded.drives, problem = loaded.problem
  let readyMade: ReadyMade | null = null
  let stage: Stage | null = null, failed = false, speed: Speed = 16
  /** An AI that has learned nothing starts with copying, also when the page was closed too early the last time. */
  const knowsNothing = () => student.bestExam === null
  let toCopy = drives.length > 0 && knowsNothing()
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
  const keep = (next: Student) => {
    student = next
    void check(storage.saveStudent(next))
    changed()
  }

  client.onMessage(m => {
    if (m.kind === 'stage') stage = m.stage
    else if (m.kind === 'failed') {
      console.error('Practice stopped:', m.message)
      failed = true
    } else if (m.kind === 'report') {
      if (m.copied) toCopy = false
      return keep(m.student)
    } else return
    changed()
  })

  const coach = {
    student: () => student,
    stage: () => stage,
    failed: () => failed,
    problem: () => problem,
    speed: () => speed,
    readyMade: () => readyMade,
    canPractise: () => drives.length > 0,
    drivers: (): Drivers =>
      ({ mine: student.best, mineCanFinish: student.bestExam?.full?.finished ?? false, readyMade: readyMade?.student.best ?? null }),

    teach(drive: Recording, road: RouteSpec) {
      drives = [...drives, drive].slice(-KEPT_DRIVES)
      toCopy = true
      void check(storage.addDrive(drive))
      coach.practise(road)
    },
    practise(own: RouteSpec) {
      const setup: Setup = { type: own.type, weather: own.weather, obstacles: own.obstacles, car: 'crossover', sensors: 'all' }
      stage = null
      failed = false
      client.start({ kind: 'start', student, drives, own, setup, teach: toCopy, speed, seed: seed() })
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
      keep(next)
      toCopy = drives.length > 0 && knowsNothing()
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
