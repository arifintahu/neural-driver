import type { Setup } from '../core/practice'
import { SENSOR_IDS, type Sensors } from '../core/sensors'
import { canFinish, hasTried, type Milestone, type Student } from '../core/student'
import type { Choice } from '../game/choice'
import type { FromWorker } from '../practice/messages'
import { percent } from './format'
import { carInText, ROUTE_NAMES, weatherName } from './names'

export type PracticeStage = Extract<FromWorker, { kind: 'stage' }>['stage'] | null
export type PracticeModel = {
  headline: string
  best: string | null
  clumsy: boolean
  bars: { lesson: number; score: number }[]
  /** The bars in words, for screen readers. */
  barsText: string
  learned: { when: string; what: string }[]
  learnedFrom: string
}

const SHOWN_LESSONS = 16
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** `setup` is what it practises with now. */
export function practiceModel(s: Student, stage: PracticeStage, setup: Setup): PracticeModel {
  // Results with another car or weather say nothing about this one.
  const tested = hasTried(s, setup)
  const bars = s.scores.map((score, i) => ({ lesson: s.lessons - s.scores.length + i + 1, score })).slice(-SHOWN_LESSONS)
  return {
    headline: headline(s, stage, tested),
    best: tested ? best(s) : null,
    clumsy: tested && s.latestScore !== null && s.latestScore < 0.5,
    bars,
    barsText: `Share of the way after each lesson. ${bars.map(b => `Lesson ${b.lesson}: ${Math.floor(b.score * 100)}%.`).join(' ')}`,
    learned: s.milestones
      .map(m => ({ when: m.lesson === 0 ? 'Before lesson 1' : `Lesson ${m.lesson}`, what: milestone(m) }))
      .reverse(),
    learnedFrom: learnedFrom(s)
  }
}

const finishesNow = (s: Student) => canFinish(s) && s.latestScore !== null && s.latestScore > 0.995

function headline(s: Student, stage: PracticeStage, tested: boolean): string {
  if (stage === 'copying') return 'Your AI is watching your drive'
  if (!tested || s.latestScore === null) return 'Your AI is getting ready'
  return finishesNow(s) ? 'Your AI finishes the road' : `Your AI now gets ${percent(s.latestScore)} of the way`
}

function best(s: Student): string | null {
  if (!s.bestExam || s.latestScore === null || finishesNow(s)) return null
  if (canFinish(s)) return 'Its best version finishes the road, and that one drives for you.'
  const its = percent(s.bestExam.score)
  return its === percent(s.latestScore) || s.bestExam.score < s.latestScore ? null : `Its best is ${its}, and that version drives for you.`
}

function milestone(m: Milestone): string {
  switch (m.kind) {
    case 'obstacle': return 'Passed its first obstacle'
    case 'fullRoute': return 'Finished the whole road'
    case 'noCrash': return 'Drove the whole road without a crash'
    case 'fasterThanItself': return `Beat its own best time by ${(m.seconds ?? 0).toFixed(1)} seconds`
    case 'fasterThanYou': return 'Beat you on the same road'
  }
}

function learnedFrom(s: Student): string {
  if (s.drivesTaught === 0 && s.copiedFrom === null) return 'It copies your drive first, then it practises on its own.'
  const runs = count(s.runs, 'practice run', 'practice runs')
  const start = s.copiedFrom === null ? '' : 'Started as the ready-made driver'
  if (start && s.drivesTaught === 0) return `${start}, then ${runs}.`
  return `${start && `${start}. `}Learned from ${s.drivesTaught} of your drives, then ${runs}.`
}

export const stoppedLine = (s: Student) => s.lessons === 0
  ? 'Practice stopped before the first lesson was over.'
  : `Practice stopped. Your AI keeps what it learned up to lesson ${s.lessons}.`

export function seesWith(on: Sensors): string {
  const names = SENSOR_IDS.filter(id => on[id]).map(id => id === 'close' ? 'close range' : id)
  if (names.length === 0) return 'All its sensors are off.'
  const last = names.pop()
  return `It sees with ${names.length > 0 ? `${names.join(', ')} and ` : ''}${last}.`
}

export function setupLine({ car, route: { type, weather, obstacles } }: Omit<Choice, 'sensors'>): string {
  const sky = weather === 'clear' ? 'clear weather' : weatherName(type, weather).toLowerCase()
  const met = { none: 'no obstacles', some: 'some obstacles', lots: 'lots of obstacles', traffic: 'slow cars' }[obstacles]
  return `${ROUTE_NAMES[type]}, ${carInText(car)}, ${sky}, ${met}`
}
