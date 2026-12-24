// The player's AI: its newest and its best version, and what it has achieved.

import { isCarId } from './cars'
import { isBetter, type Exam } from './exam'
import { createNets, isUsable, weightsOf, type Weights } from './pilot'
import type { Setup } from './practice'
import { isRouteSpec, ROUTE_TYPES, type RouteType } from './route'
import { DEFAULT_SENSORS, isSensors, sameSensors, SENSOR_IDS, type Sensors } from './sensors'

export type Milestone = {
  kind: 'obstacle' | 'fullRoute' | 'noCrash' | 'fasterThanItself' | 'fasterThanYou'
  /** 0 when it came straight from the player's drive, before any lesson. */
  lesson: number
  /** How much faster, for `fasterThanItself`. */
  seconds?: number
}
export type Student = {
  version: 1
  route: RouteType
  /** `sensors` is null when it was tested before weather changed what they see. Those results count for no setup. */
  setup: Omit<Setup, 'sensors'> & { sensors: Sensors | null } | null
  lessons: number
  /** Lessons since the last taught drive. */
  sinceTeaching: number
  /** Practice attempts. */
  runs: number
  drivesTaught: number
  latest: Weights
  best: Weights
  bestExam: Exam | null
  /** Score of `latest`. */
  latestScore: number | null
  /** Time of its fastest full road. */
  fastest: number | null
  badLessons: number
  /** One score per lesson. */
  scores: number[]
  milestones: Milestone[]
  /** Version of the ready-made driver it started from. */
  copiedFrom: number | null
  /** The best AI for sensors that were used before. Practice with others can replace `best`. */
  bySensors?: Record<string, Weights>
}

const BAD = 0.15, MOST_BAD_LESSONS = 3

/** `from` is what another AI has learned already. */
export function createStudent(rng: () => number, route: RouteType, from?: Weights): Student {
  const start = from ?? weightsOf(createNets(rng))
  return {
    version: 1, route, setup: null, lessons: 0, sinceTeaching: 0, runs: 0, drivesTaught: 0,
    latest: start, best: start, bestExam: null, latestScore: null, fastest: null, badLessons: 0,
    scores: [], milestones: [], copiedFrom: null
  }
}

export const canFinish = (s: Student) => s.bestExam?.full?.finished ?? false

export const afterCopy = (s: Student, w: Weights, exam: Exam): Student =>
  tested({ ...s, drivesTaught: s.drivesTaught + 1, sinceTeaching: 0, badLessons: 0 }, w, exam)

export function afterLesson(s: Student, w: Weights, exam: Exam, runs: number): Student {
  const next = { ...s, lessons: s.lessons + 1, sinceTeaching: s.sinceTeaching + 1, runs: s.runs + runs }
  if (!isUsable(w)) return backToBest(next)
  const after = tested({ ...next, scores: [...s.scores, exam.score] }, w, exam)
  const badLessons = exam.score < after.bestExam!.score - BAD ? s.badLessons + 1 : 0
  return badLessons >= MOST_BAD_LESSONS ? backToBest(after) : { ...after, badLessons }
}

const PARTS = ['type', 'weather', 'obstacles', 'car'] as const

/** Whether its last test used this setup. */
export const hasTried = (s: Student, setup: Setup): boolean =>
  s.bestExam !== null && s.setup !== null && PARTS.every(part => s.setup![part] === setup[part])
    && s.setup.sensors !== null && sameSensors(s.setup.sensors, setup.sensors)

const keyOf = (on: Sensors) => SENSOR_IDS.filter(id => on[id]).join() || 'none'

/** On a changed setup the old test results mean nothing, so both versions are tested again. */
export function retest(s: Student, setup: Setup, exam: (w: Weights) => Exam): Student {
  if (!s.bestExam || hasTried(s, setup)) return { ...s, setup }
  const old = s.setup?.sensors, bySensors = { ...s.bySensors }
  if (old && !sameSensors(old, setup.sensors)) {
    bySensors[keyOf(old)] = s.best
    s = { ...s, bySensors }
    const earlier = bySensors[keyOf(setup.sensors)]
    if (earlier && earlier !== s.best && isBetter(exam(earlier), exam(s.best))) s = { ...s, best: earlier, latest: earlier }
  }
  const best = exam(s.best), latest = s.latest === s.best ? best : exam(s.latest), latestWins = isBetter(latest, best)
  const bestExam = latestWins ? latest : best
  return {
    ...s, setup, bestExam, best: latestWins ? s.latest : s.best, latestScore: latest.score, badLessons: 0,
    fastest: bestExam.full?.finished ? bestExam.full.time : null
  }
}

export const raceWon = (s: Student): Student => ({ ...s, milestones: reach(s, 'fasterThanYou') })

const backToBest = (s: Student): Student =>
  ({ ...s, latest: s.best, latestScore: s.bestExam?.score ?? null, badLessons: 0 })

function tested(s: Student, w: Weights, exam: Exam): Student {
  if (!isUsable(w)) return backToBest(s)
  const next = { ...s, latest: w, latestScore: exam.score }
  if (!s.bestExam || isBetter(exam, s.bestExam)) Object.assign(next, { best: w, bestExam: exam })

  if (exam.obstaclesPassed > 0) next.milestones = reach(next, 'obstacle')
  if (!exam.full?.finished) return next
  next.milestones = reach(next, 'fullRoute')
  if (exam.full.setbacks === 0) next.milestones = reach(next, 'noCrash')
  const { time } = exam.full
  if (s.fastest !== null && s.fastest - time >= 0.1) {
    next.milestones = [
      ...next.milestones.filter(m => m.kind !== 'fasterThanItself'),
      { kind: 'fasterThanItself', lesson: next.lessons, seconds: s.fastest - time }
    ]
  }
  next.fastest = Math.min(s.fastest ?? Infinity, time)
  return next
}

/** The milestones with one more, unless it was reached before. */
const reach = (s: Student, kind: Milestone['kind']): Milestone[] =>
  s.milestones.some(m => m.kind === kind) ? s.milestones : [...s.milestones, { kind, lesson: s.lessons }]

const KINDS = ['obstacle', 'fullRoute', 'noCrash', 'fasterThanItself', 'fasterThanYou']

/** An AI from storage or from a file, or null when it is damaged. */
export function readStudent(x: unknown): Student | null {
  const setup = (x as { setup?: { weather?: unknown; sensors?: unknown } | null } | null)?.setup
  // Before the sensor screen. In clear weather it saw exactly what the first three sensors see now.
  if (setup?.sensors === 'all') {
    x = { ...x as object, setup: { ...setup, sensors: setup.weather === 'clear' ? DEFAULT_SENSORS : null } }
  }
  return isStudent(x) ? x : null
}

function isStudent(x: unknown): x is Student {
  if (typeof x !== 'object' || x === null) return false
  const s = x as Student
  const number = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0
  const orNull = (n: unknown, check: (n: any) => boolean) => n === null || check(n)
  const share = (n: unknown) => number(n) && (n as number) <= 1
  const weightsByName = (all: unknown) => typeof all === 'object' && all !== null && Object.values(all).every(isUsable)
  const setup = (v: NonNullable<Student['setup']>) => v?.type === s.route && isRouteSpec({ ...v, seed: 0 }) && isCarId(v.car)
    && orNull(v.sensors, isSensors)
  const exam = (e: Exam) => share(e?.score) && number(e.finished) && number(e.obstaclesPassed)
    && orNull(e.full, f => typeof f?.finished === 'boolean' && number(f.time) && number(f.setbacks))
  return s.version === 1 && ROUTE_TYPES.includes(s.route) && isUsable(s.latest) && isUsable(s.best)
    && [s.lessons, s.sinceTeaching, s.runs, s.drivesTaught, s.badLessons].every(number)
    && orNull(s.latestScore, share) && orNull(s.fastest, number) && orNull(s.copiedFrom, number)
    && orNull(s.setup, setup) && (s.bySensors === undefined || weightsByName(s.bySensors)) && orNull(s.bestExam, exam)
    && Array.isArray(s.scores) && s.scores.every(share)
    && Array.isArray(s.milestones) && s.milestones.every(m =>
      KINDS.includes(m?.kind) && number(m.lesson) && (m.seconds === undefined || number(m.seconds)))
}
