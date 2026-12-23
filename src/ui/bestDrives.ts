// The fastest drive on each road, kept until the page is closed.

const NAMES = ['First quarter', 'Second quarter', 'Third quarter', 'Last quarter']

export type SectionRow = { name: string; time: number; best: number | null }

export function createBestDrives() {
  const best = new Map<number, number[]>()
  return {
    /** Remembers a drive and returns the best one before it. `sections` is the total time at the end of each section. */
    add(seed: number, sections: number[]): number[] | null {
      const before = best.get(seed) ?? null
      if (!before || sections[sections.length - 1] < before[before.length - 1]) best.set(seed, sections)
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
