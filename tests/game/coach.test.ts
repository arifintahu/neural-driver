import { beforeEach, describe, expect, it } from 'vitest'
import { rng } from '../../src/core/math'
import type { Recording } from '../../src/core/recording'
import type { RouteType } from '../../src/core/route'
import { afterCopy, createStudent, type Student } from '../../src/core/student'
import { createCoach, type Coach } from '../../src/game/coach'
import { FIRST_CHOICE, type Choice } from '../../src/game/choice'
import type { ReadyMade } from '../../src/game/readyMade'
import type { Loaded } from '../../src/game/storage'
import type { FromWorker, Start } from '../../src/practice/messages'
import { DEFAULT_SENSORS } from '../../src/core/sensors'

const road = FIRST_CHOICE
const onType = (type: RouteType): Choice => ({ car: 'jeep', route: { type, seed: 8, weather: 'rain', obstacles: 'lots' }, sensors: DEFAULT_SENSORS })
const driveOn = (type: RouteType) => ({ version: 1, count: 1, route: onType(type).route }) as Recording
const drive = { version: 1, count: 1, route: road.route } as Recording
const blank = createStudent(rng(1), 'coast')
const taught: Student = afterCopy(blank, blank.latest, { score: 0.4, finished: 0, obstaclesPassed: 0, full: null })
const empty: Loaded = { students: {}, lastTrained: null, drives: [], best: {}, drift: {}, choice: null, help: true, sound: true, cockpit: false, problem: 'none' }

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
  expect(starts[0]).toMatchObject({ teach: true, drives: [drive], own: road.route, speed: 16 })
  expect(starts[0].setup).toEqual({ type: 'coast', weather: 'clear', obstacles: 'some', car: 'crossover', sensors: DEFAULT_SENSORS })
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
  make({ drives: [drive], students: { coast: taught } }).practise(road)
  expect(starts.map(s => s.teach)).toEqual([true, false])
})

it('only the newest 10 drives of a type are used', () => {
  const coach = make({ drives: [driveOn('snow'), ...Array(10).fill(drive)], students: { coast: taught } })
  const last = { ...drive, count: 2 }
  coach.teach(last, road)
  expect(starts[0].drives).toHaveLength(10)
  expect(starts[0].drives[9]).toBe(last)
})

it('can practise with a drive or with an AI that has learned something', () => {
  expect(make().canPractise()).toBe(false)
  expect(make({ students: { coast: taught } }).canPractise()).toBe(true)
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
  const coach = make({ drives: [drive], students: { coast: taught } })
  coach.replace(blank)
  expect(stops).toBe(1)
  expect(coach.student()).toBe(blank)
  expect(saved.students).toEqual([blank])
  expect(coach.canPractise()).toBe(true)
  coach.practise(road)
  expect(starts[0].teach).toBe(true)
})

it('does not copy old drives over a finished AI from a file', () => {
  const coach = make({ drives: [drive], students: { coast: blank } })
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
  const coach = make({ students: { coast: taught } })
  coach.lostRace()
  coach.lostRace()
  expect(coach.student().milestones.map(m => m.kind)).toEqual(['fasterThanYou'])
})

it('hands out who drives', () => {
  const coach = make({ students: { coast: taught } })
  expect(coach.drivers(road)).toEqual({ mine: taught.best, sensors: DEFAULT_SENSORS, mineCanFinish: false, readyMade: null })
  coach.setReadyMades({ coast: { student: blank } as ReadyMade })
  expect(coach.drivers(road).readyMade).toBe(blank)
})

it('says when another tab has a newer AI', async () => {
  studentSaving = 'otherTab'
  const coach = make({ students: { coast: taught } })
  coach.lostRace()
  await settle()
  expect(coach.problem()).toBe('otherTab')
})

describe('one AI for each kind of road', () => {
  const report = (s: Student) => tell({ kind: 'report', student: s, copied: false })

  it('practises with the car, the road and only the drives of its type', () => {
    const coach = make({ drives: [drive, driveOn('snow')], students: { coast: taught } })
    coach.practise(onType('snow'))
    expect(starts[0]).toMatchObject({ teach: true, drives: [driveOn('snow')], own: onType('snow').route })
    expect(starts[0].setup).toEqual({ type: 'snow', weather: 'rain', obstacles: 'lots', car: 'jeep', sensors: DEFAULT_SENSORS })
    expect(coach.student().route).toBe('snow')
    coach.select('forest')
    expect(coach.canPractise()).toBe(false)
  })

  it('a new type starts from the type trained last', () => {
    const other = afterCopy(createStudent(rng(9), 'circuit'), createStudent(rng(9), 'circuit').latest, taught.bestExam!)
    const coach = make({ students: { coast: taught, circuit: other }, lastTrained: 'circuit' })
    coach.select('snow')
    expect(coach.student()).toMatchObject({ route: 'snow', bestExam: null, lessons: 0 })
    expect(coach.student().latest).toBe(other.best)
    coach.practise(road)
    report({ ...taught, lessons: 1 })
    coach.select('snow')
    expect(coach.student().latest).toBe(taught.best)
    // Phase 2 did not remember what was trained last.
    const old = make({ students: { coast: taught } })
    old.select('forest')
    expect(old.student().latest).toBe(taught.best)
  })

  it('a late report from the old type is ignored after select', () => {
    const coach = make({ drives: [drive], students: { coast: taught } })
    coach.practise(road)
    coach.select('snow')
    expect(stops).toBe(1)
    report({ ...taught, lessons: 7 })
    expect(saved.students).toEqual([])
    expect(coach.student().route).toBe('snow')
    coach.select('coast')
    expect(coach.student()).toBe(taught)
  })

  it('a file goes to its own type and selects nothing else', () => {
    const coach = make({ students: { coast: taught } }), snow = createStudent(rng(4), 'snow')
    expect(coach.studentOf('snow')).toBeNull()
    coach.replace(snow)
    expect(coach.student()).toBe(taught)
    expect([coach.studentOf('coast'), coach.studentOf('snow')]).toEqual([taught, snow])
    coach.select('snow')
    expect(coach.student()).toBe(snow)
  })

  it('races the ready-made driver of the chosen road, but not among slow cars', () => {
    const coach = make(), { route } = road, icy = createStudent(rng(5), 'snow')
    coach.setReadyMades({ coast: { student: blank } as ReadyMade, snow: { student: icy } as ReadyMade })
    for (const c of [road, { ...road, car: 'suv' as const }, { ...road, route: { ...route, seed: 77, weather: 'fog' as const, obstacles: 'lots' as const } }]) {
      expect(coach.drivers(c).readyMade).toBe(blank)
    }
    expect(coach.drivers({ ...road, route: { ...route, obstacles: 'traffic' } }).readyMade).toBeNull()
    expect(coach.drivers(onType('snow')).readyMade).toBe(icy)
    expect(coach.drivers(onType('forest')).readyMade).toBeNull()
  })
})

it('knows which AI practised last', () => {
  expect(make().latest()).toBeNull()
  expect(make({ students: { coast: taught } }).latest()).toBe(taught)
  const forest: Student = { ...taught, route: 'forest' }
  const coach = make({ students: { coast: taught, forest }, lastTrained: 'forest' })
  expect(coach.latest()).toBe(forest)
  expect(coach.student()).toBe(taught)
})

it('the AI drives with the chosen sensors', () => {
  const sensors = { ...DEFAULT_SENSORS, lidar: false }
  expect(make().drivers({ ...road, sensors }).sensors).toEqual(sensors)
})
