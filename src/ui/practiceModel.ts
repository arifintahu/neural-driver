import type { RouteSpec } from '../core/route'
import { canFinish, type Milestone, type Student } from '../core/student'
import type { FromWorker } from '../practice/messages'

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
/** Only a finished full-length road counts as 100%. */
const percent = (score: number) => `${Math.min(99, Math.round(score * 100))}%`
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function practiceModel(s: Student, stage: PracticeStage): PracticeModel {
  const bars = s.scores.map((score, i) => ({ lesson: s.lessons - s.scores.length + i + 1, score })).slice(-SHOWN_LESSONS)
  return {
    headline: headline(s, stage),
    best: best(s),
    clumsy: s.latestScore !== null && s.latestScore < 0.5,
    bars,
    barsText: `Share of the way after each lesson. ${bars.map(b => `Lesson ${b.lesson}: ${Math.floor(b.score * 100)}%.`).join(' ')}`,
    learned: s.milestones
      .map(m => ({ when: m.lesson === 0 ? 'Before lesson 1' : `Lesson ${m.lesson}`, what: milestone(m) }))
      .reverse(),
    learnedFrom: learnedFrom(s)
  }
}

const finishesNow = (s: Student) => canFinish(s) && s.latestScore !== null && s.latestScore > 0.995

function headline(s: Student, stage: PracticeStage): string {
  if (stage === 'copying') return 'Your AI is watching your drive'
  if (s.latestScore === null) return 'Your AI is getting ready'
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

export function setupLine(road: RouteSpec): string {
  return `Coast road, crossover, clear weather, ${road.obstacles === 'none' ? 'no' : road.obstacles} obstacles`
}

/** One line about the AI for the start screen. */
export function aiLine(s: Student): string {
  if (!s.bestExam) return 'Your AI has not learned anything yet. Drive a road, then teach it.'
  if (!canFinish(s)) return `Your AI gets ${percent(s.bestExam.score)} of the way.`
  const seconds = Math.round(s.bestExam.full!.time)
  return `Your AI finishes the road in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}.`
}
