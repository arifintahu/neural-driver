// The fastest drive on each road, with each car.

import type { BestTimes } from '../game/storage'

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

export function compareSections(sections: number[], best: number[] | null): SectionRow[] {
  const spent = (list: number[], i: number) => list[i] - (i ? list[i - 1] : 0)
  const last = sections.length - 1
  return [
    ...sections.map((_, i) => ({ name: NAMES[i], time: spent(sections, i), best: best && spent(best, i) })),
    { name: 'Whole road', time: sections[last], best: best && best[last] }
  ]
}
