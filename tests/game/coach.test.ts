import { beforeEach, expect, it } from 'vitest'
import { rng } from '../../src/core/math'
import type { Recording } from '../../src/core/recording'
import type { RouteSpec } from '../../src/core/route'
import { afterCopy, createStudent, type Student } from '../../src/core/student'
import { createCoach, type Coach } from '../../src/game/coach'
import type { ReadyMade } from '../../src/game/readyMade'
import type { Loaded } from '../../src/game/storage'
import type { FromWorker, Start } from '../../src/practice/messages'

const road: RouteSpec = { type: 'coast', seed: 3, weather: 'clear', obstacles: 'some' }
const drive = { version: 1, count: 1 } as Recording
const blank = createStudent(rng(1))
const taught: Student = afterCopy(blank, blank.latest, { score: 0.4, finished: 0, obstaclesPassed: 0, full: null })
const empty: Loaded = { student: null, drives: [], best: {}, help: true, problem: 'none' }

let starts: Start[], stops: number, saved: { students: Student[]; drives: Recording[] }, canSave: boolean
let studentSaving: 'saved' | 'failed' | 'otherTab'
let tell: (m: FromWorker) => void
const make = (loaded: Partial<Loaded> = {}): Coach => createCoach({
  loaded: { ...empty, ...loaded },
  storage: {
    saveStudent: async s => { saved.students.push(s); return studentSaving },
    addDrive: async r => { saved.drives.push(r); return canSave }
  },
  client: {
    start: m => { starts.push(m) }, setSpeed() {}, stop() { stops++ },
    onMessage(fn) { tell = fn; return () => {} }
  },
  random: rng(5)
})
const settle = () => new Promise(done => setTimeout(done))

beforeEach(() => {
  starts = []
  stops = 0
  saved = { students: [], drives: [] }
  canSave = true
  studentSaving = 'saved'
})

it('saves a taught drive and copies it first', () => {
  const coach = make()
  coach.teach(drive, road)
  expect(saved.drives).toEqual([drive])
  expect(starts[0]).toMatchObject({ teach: true, drives: [drive], own: road, speed: 16 })
  expect(starts[0].setup).toEqual({ type: 'coast', weather: 'clear', obstacles: 'some', car: 'crossover', sensors: 'all' })
})

it('keeps and saves what practice reports', () => {
  const coach = make()
  coach.teach(drive, road)
  tell({ kind: 'stage', stage: 'copying' })
  expect(coach.stage()).toBe('copying')
  tell({ kind: 'report', student: taught, copied: true })
  expect(coach.student()).toBe(taught)
  expect(saved.students).toEqual([taught])
})

it('copies a drive later when practice stopped before it was copied', () => {
  const coach = make()
  coach.teach(drive, road)
  coach.stop()
  coach.practise(road)
  expect(starts[1].teach).toBe(true)
  tell({ kind: 'report', student: taught, copied: true })
  coach.practise(road)
  expect(starts[2].teach).toBe(false)
})

it('copies a drive that was saved before the page closed too early', () => {
  make({ drives: [drive] }).practise(road)
  make({ drives: [drive], student: taught }).practise(road)
  expect(starts.map(s => s.teach)).toEqual([true, false])
})

it('only the newest 20 drives are used', () => {
  const coach = make({ drives: Array(20).fill(drive), student: taught })
  const last = { ...drive, count: 2 }
  coach.teach(last, road)
  expect(starts[0].drives).toHaveLength(20)
  expect(starts[0].drives[19]).toBe(last)
})

it('can practise only with a drive', () => {
  expect(make().canPractise()).toBe(false)
  expect(make({ drives: [drive] }).canPractise()).toBe(true)
})

it('says that practice failed until it starts again', () => {
  const coach = make()
  coach.teach(drive, road)
  tell({ kind: 'failed', message: 'broken' })
  expect(coach.failed()).toBe(true)
  coach.practise(road)
  expect(coach.failed()).toBe(false)
})

it('replacing the AI stops practice, saves, and keeps the drives', () => {
  const coach = make({ drives: [drive], student: taught })
  coach.replace(blank)
  expect(stops).toBe(1)
  expect(coach.student()).toBe(blank)
  expect(saved.students).toEqual([blank])
  expect(coach.canPractise()).toBe(true)
  coach.practise(road)
  expect(starts[0].teach).toBe(true)
})

it('does not copy old drives over a finished AI from a file', () => {
  const coach = make({ drives: [drive], student: blank })
  coach.replace({ ...taught, copiedFrom: 1, drivesTaught: 0 })
  coach.practise(road)
  expect(starts[0].teach).toBe(false)
})

it('says when saving fails', async () => {
  canSave = false
  const coach = make()
  expect(coach.problem()).toBe('none')
  coach.teach(drive, road)
  await settle()
  expect(coach.problem()).toBe('unavailable')
})

it('remembers once that the AI beat the player', () => {
  const coach = make({ student: taught })
  coach.lostRace()
  coach.lostRace()
  expect(coach.student().milestones.map(m => m.kind)).toEqual(['fasterThanYou'])
})

it('hands out who drives', () => {
  const coach = make({ student: taught })
  expect(coach.drivers()).toEqual({ mine: taught.best, mineCanFinish: false, readyMade: null })
  coach.setReadyMade({ student: blank } as ReadyMade)
  expect(coach.drivers().readyMade).toBe(blank.best)
})

it('says when another tab has a newer AI', async () => {
  studentSaving = 'otherTab'
  const coach = make({ student: taught })
  coach.lostRace()
  await settle()
  expect(coach.problem()).toBe('otherTab')
})
