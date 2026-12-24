import { DT } from '../core/drive'

export type Clock = {
  /** How many steps to take now, and how far the leftover time is towards the next one. */
  advance(elapsed: number): { steps: number; alpha: number }
  reset(): void
}

/** Turns uneven frame times into fixed steps. Time beyond `maxSteps` is dropped, so a slow frame slows the game down. */
export function createClock(maxSteps = 5): Clock {
  let left = 0
  return {
    advance(elapsed) {
      left += Math.max(0, elapsed)
      const due = Math.floor(left / DT + 1e-9)
      left = due > maxSteps ? 0 : Math.max(0, left - due * DT)
      return { steps: Math.min(due, maxSteps), alpha: Math.min(1, left / DT) }
    },
    reset() { left = 0 }
  }
}
