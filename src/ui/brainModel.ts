import type { Weights } from '../core/pilot'
import { activeNumbers, type SensorId, type Sensors } from '../core/sensors'
import type { Student } from '../core/student'

/** A part of the 35 numbers that the AI reads. */
export type Group = { id: SensorId | 'self'; name: string; line: string; from: number; count: number; on: boolean }
export type Line = { layer: 0 | 1 | 2; from: number; to: number; weight: number }

const GROUPS: Omit<Group, 'on'>[] = [
  { id: 'lidar', name: 'Lidar', line: 'How far to edges and obstacles', from: 0, count: 16 },
  { id: 'camera', name: 'Camera', line: 'The road and the next bend', from: 16, count: 2 },
  { id: 'radar', name: 'Radar', line: 'The nearest car ahead', from: 18, count: 2 },
  { id: 'close', name: 'Close range', line: 'The last 5 metres', from: 20, count: 10 },
  { id: 'self', name: 'Itself', line: 'Its speed and its car', from: 30, count: 5 }
]

/** The number of dots in each column. */
export const COLUMNS = [35, 24, 16, 2]

export const brainGroups = (on: Sensors): Group[] => GROUPS.map(g => ({ ...g, on: g.id === 'self' || on[g.id] }))

/** The strongest connections into every dot, from the real weights. All of them would be a grey area. */
export function strongest(w: Weights, perDot = 3): Line[] {
  return ([0, 1, 2] as const).flatMap(layer => {
    const all = w.policy[layer * 2], inputs = COLUMNS[layer]
    return Array.from({ length: COLUMNS[layer + 1] }, (_, to) =>
      Array.from(all.subarray(to * inputs, (to + 1) * inputs), (weight, from): Line => ({ layer, from, to, weight }))
        .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight)).slice(0, perDot)
    ).flat()
  })
}

/** How bright each number is drawn, 0..1. Distances are 1 when nothing is there. */
export function brightness(inputs: Float32Array): number[] {
  const isDistance = (i: number) => i < 16 || i === 18 || i >= 20 && i < 30
  return Array.from(inputs, (n, i) => Math.min(1, Math.abs(isDistance(i) ? 1 - n : n)))
}

export function brainText(s: Student, on: Sensors): { title: string; line: string; empty: boolean } {
  const empty = s.bestExam === null
  return {
    empty, title: 'Inside your AI\'s brain',
    line: empty
      ? 'It has not learned anything yet, so it drives at random. Drive a road and teach it.'
      : `It reads ${activeNumbers(on)} numbers, 50 times a second, and turns them into steering and pedals. Practice changes how strongly the dots are connected.`
  }
}

const word = (n: number, [low, middle, high]: string[]) => n < -0.05 ? low : n > 0.05 ? high : middle
export const steeringWord = (n: number) => word(n, ['Steering left', 'Going straight', 'Steering right'])
export const pedalWord = (n: number) => word(n, ['Braking', 'Rolling', 'Accelerating'])
