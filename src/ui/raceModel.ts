import type { Drive } from '../core/drive'
import type { Input } from '../core/vehicle'
import type { Rival } from '../game/game'
import { compareSections } from './bestDrives'
import { formatTime } from './format'

export type RaceRow = { name: string; you: string; rival: string; faster: 'You' | 'AI' | null }
export type RaceModel = { headline: string; table: { rival: string; rows: RaceRow[] } | null }

const LEVEL = 0.05
const nameOf = (rival: Rival) => rival === 'mine' ? 'your AI' : 'the ready-made driver'
const capital = (text: string) => text[0].toUpperCase() + text.slice(1)
const whole = (d: Drive) => d.sections[d.sections.length - 1]

export function raceModel(drive: Drive, ghost: Drive | null, rival: Rival, drivenBy: 'you' | 'ai' | 'both'): RaceModel {
  const raced = drivenBy === 'you' && ghost !== null && rival !== null
  return {
    headline: raced ? raceHeadline(drive, ghost, rival) : headline(drive, drivenBy),
    table: raced ? { rival: rival === 'mine' ? 'Your AI' : 'Ready-made', rows: rows(drive, ghost) } : null
  }
}

function headline(drive: Drive, drivenBy: 'you' | 'ai' | 'both'): string {
  if (drive.status !== 'finished') return 'Your AI did not finish'
  const who = { you: 'You', ai: 'Your AI', both: 'You and your AI' }[drivenBy]
  return `${who} finished in ${formatTime(whole(drive))}`
}

function raceHeadline(drive: Drive, ghost: Drive, rival: Rival): string {
  if (ghost.status !== 'finished') return `You won, ${nameOf(rival)} did not finish`
  const gap = whole(ghost) - whole(drive)
  if (Math.abs(gap) < LEVEL) return `You and ${nameOf(rival)} finished level`
  return `${gap > 0 ? 'You' : capital(nameOf(rival))} won by ${Math.abs(gap).toFixed(1)} s`
}

function rows(drive: Drive, ghost: Drive): RaceRow[] {
  const done = ghost.status === 'finished', all = compareSections(drive.sections, ghost.sections)
  return all.map(({ name, time, best }, i) => {
    const isWhole = i === all.length - 1
    const known = isWhole ? done : i < ghost.sections.length
    return {
      name, you: formatTime(time),
      rival: known ? formatTime(best!) : isWhole ? 'Did not finish' : '',
      faster: !known ? 'You' : Math.abs(time - best!) < LEVEL ? null : time < best! ? 'You' : 'AI'
    }
  })
}

/** The gap to the ghost while driving. Positive when the ghost is ahead. */
export function gapModel(gap: number | null, rival: Rival): { title: string; detail: string } | null {
  if (gap === null || rival === null) return null
  if (Math.abs(gap) < LEVEL) return { title: `Level with ${nameOf(rival)}`, detail: '' }
  return { title: `${capital(nameOf(rival))} is ${gap > 0 ? 'ahead' : 'behind'}`, detail: `${Math.abs(gap).toFixed(1)} s` }
}

/** What the AI does with steering and pedals, in words and as numbers from -1 to 1. */
export function aiDoing({ steer, throttle, brake }: Input) {
  const side = steer < 0 ? 'left' : 'right', turn = Math.abs(steer)
  const steering = turn < 0.04 ? 'Straight' : turn < 0.2 ? `A little ${side}` : capital(side)
  const pedals = brake > 0.05 ? 'Braking' : throttle > 0.7 ? 'Full power' : throttle > 0.15 ? 'Some power' : 'Rolling'
  const going = turn < 0.04 ? 'Going straight' : `Turning ${steering.toLowerCase()}`
  return { sentence: `${going}, ${pedals.toLowerCase()}`, steering, pedals, steer, pedal: brake > 0.05 ? -brake : throttle }
}
