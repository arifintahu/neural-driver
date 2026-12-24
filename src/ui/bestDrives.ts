// The fastest drive and the best drift score on each road, with each car.

import type { BestDrifts, BestTimes } from '../game/storage'
import { formatPoints } from './format'

const NAMES = ['First quarter', 'Second quarter', 'Third quarter', 'Last quarter']

export type SectionRow = { name: string; time: number; best: number | null }

/** `onChange` gets all best times after each new one, for saving. */
export function createBestDrives(initial: BestTimes = {}, onChange: (best: BestTimes) => void = () => {}) {
  const best = { ...initial }
  return {
    /** Remembers a drive and returns the best one before it. `key` comes from `bestKey`, and `sections` is the total time at the end of each section. */
    add(key: string, sections: number[]): number[] | null {
      const before = best[key] ?? null
      if (!before || sections[sections.length - 1] < before[before.length - 1]) {
        best[key] = [...sections]
        onChange({ ...best })
      }
      return before
    }
  }
}

/** `onChange` gets all best scores after each new one, for saving. */
export function createBestDrifts(initial: BestDrifts = {}, onChange: (best: BestDrifts) => void = () => {}) {
  const best = { ...initial }
  return {
    /** Remembers a score and returns the best one before it. */
    add(key: string, score: number): number | null {
      const before = best[key] ?? null
      if (score > (before ?? 0)) {
        best[key] = score
        onChange({ ...best })
      }
      return before
    }
  }
}

/** For the results. Null after a drive without a drift. */
export function driftLine(score: number, best: number | null): string | null {
  if (score === 0) return null
  if (best === null) return `Drift score ${formatPoints(score)}.`
  if (score > best) return `New best drift score, ${formatPoints(score)}. Before it was ${formatPoints(best)}.`
  return `Drift score ${formatPoints(score)}. Your best is ${formatPoints(best)}.`
}

export function compareSections(sections: number[], best: number[] | null): SectionRow[] {
  const spent = (list: number[], i: number) => list[i] - (i ? list[i - 1] : 0)
  const last = sections.length - 1
  return [
    ...sections.map((_, i) => ({ name: NAMES[i], time: spent(sections, i), best: best && spent(best, i) })),
    { name: 'Whole road', time: sections[last], best: best && best[last] }
  ]
}
