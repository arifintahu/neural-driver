// The ready-made drivers that come with the game, in public/drivers.

import type { Student } from '../core/student'
import { importAi } from './aiFile'
import type { Choice } from './choice'

export type ManifestEntry = {
  route: 'coast'
  version: number
  date: string
  file: string
  /** Measured on the 20 release roads, 0..1. */
  finishRate: number
  noCrashRate: number
  /** In seconds, penalties included. */
  medianTime: number
}
export type ReadyMade = { entry: ManifestEntry; student: Student }

/** Roads that decide about a release. They are never used for practice. */
export const RELEASE_SEEDS = Array.from({ length: 20 }, (_, i) => 7001 + i)

export function shouldRelease(next: ManifestEntry, current: ManifestEntry | null): boolean {
  if (!current || next.finishRate > current.finishRate) return true
  return next.finishRate === current.finishRate && next.medianTime < current.medianTime
}

/** The driver, if it was measured with this car, kind of road and weather. It never met slow cars. */
export const readyMadeFor = (r: ReadyMade | null, { car, route }: Choice): ReadyMade | null =>
  r && route.type === r.entry.route && car === 'crossover' && route.weather === 'clear' && route.obstacles !== 'traffic' ? r : null

/** Null when there is none or it cannot be read. The game works without it. */
export async function loadReadyMade(fetcher: typeof fetch = fetch): Promise<ReadyMade | null> {
  try {
    const get = async (file: string) => {
      const response = await fetcher(`/drivers/${file}`)
      if (!response.ok) throw new Error(`${file} is missing`)
      return response
    }
    const manifest: ManifestEntry[] = await (await get('manifest.json')).json()
    const entry = manifest.find(e => e.route === 'coast')
    if (!entry) return null
    const student = importAi(await (await get(entry.file)).text())
    return typeof student === 'string' ? null : { entry, student }
  } catch {
    return null
  }
}
