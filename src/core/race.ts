// The time between two cars on the same road.

import { totalTime, type Drive } from './drive'

const MARK = 10

export type Race = {
  step(you: Drive, ai: Drive): void
  /** Seconds between the cars at the last place both have passed. Positive when the AI is ahead. */
  gap(): number | null
}

export function createRace(): Race {
  /** When each car first passed every 10 m. */
  const you: number[] = [], ai: number[] = []
  const pass = (times: number[], d: Drive) => {
    while (d.place.s >= d.route.startS + MARK * (times.length + 1)) times.push(totalTime(d))
  }
  return {
    step(yours, theirs) {
      pass(you, yours)
      pass(ai, theirs)
    },
    gap() {
      const last = Math.min(you.length, ai.length) - 1
      return last < 0 ? null : you[last] - ai[last]
    }
  }
}
