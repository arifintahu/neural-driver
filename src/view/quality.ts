export type Quality = 'low' | 'medium' | 'high'

export type QualitySettings = {
  /** Upper limit; a screen with fewer pixels uses its own. */
  pixelRatio: number
  /** 0 turns shadows off. */
  shadowSize: number
  viewDistance: number
  /** Grass clumps around the car. */
  grass: number
  /** Share of the planned trees, bushes and rocks. */
  trees: number
}

export const QUALITY: Record<Quality, QualitySettings> = {
  low: { pixelRatio: 1, shadowSize: 0, viewDistance: 350, grass: 0, trees: 0.5 },
  medium: { pixelRatio: 1.25, shadowSize: 1024, viewDistance: 600, grass: 4000, trees: 1 },
  high: { pixelRatio: 2, shadowSize: 2048, viewDistance: 900, grass: 12000, trees: 1 }
}

const LEVELS: Quality[] = ['low', 'medium', 'high']
const WINDOW = 2
const SLOW = 0.02
/** Just above one frame of a 60 Hz screen, which never shows shorter ones. */
const STEADY = 0.0175
const STEADY_FOR = 10
const BETWEEN_CHANGES = 5
const PAUSE = 0.25

/** Picks a quality from how long frames take. It goes up only once, so it cannot swing back and forth. */
export function createQualityPicker(start: Quality) {
  let level = LEVELS.indexOf(start)
  let time = 0, frames = 0, steady = 0, sinceChange = Infinity, raised = false
  const change = (to: number) => {
    level = to
    steady = sinceChange = 0
    return LEVELS[level]
  }
  return {
    /** Returns the new quality when it should change. */
    frame(elapsed: number): Quality | null {
      if (elapsed > PAUSE) return null
      time += elapsed
      sinceChange += elapsed
      frames++
      if (time < WINDOW) return null
      const average = time / frames
      steady = average <= STEADY ? steady + time : 0
      time = frames = 0
      if (sinceChange < BETWEEN_CHANGES) return null
      if (average > SLOW && level > 0) return change(level - 1)
      if (steady >= STEADY_FOR - 0.1 && !raised && level < LEVELS.length - 1) {
        raised = true
        return change(level + 1)
      }
      return null
    }
  }
}
