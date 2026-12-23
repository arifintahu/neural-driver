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
