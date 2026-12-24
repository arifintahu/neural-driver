// Checks the ready-made drivers: each has to finish at least 8 of 10 clear roads with every car, and the manifest has to be true.
// Run with `npm run check:drivers`. Takes a few minutes.

import { readFileSync } from 'node:fs'
import { CARS } from '../src/core/cars'
import { ROUTE_TYPES } from '../src/core/route'
import { loadReadyMades, measure, releaseRuns, type Measured } from '../src/game/readyMade'

const NEEDED = 0.8
/** Used nowhere else. */
const ROADS = Array.from({ length: 10 }, (_, i) => 7101 + i)

const fromDisk = (async (url: string) => {
  const text = readFileSync(`public${url}`, 'utf8')
  return { ok: true, text: async () => text, json: async () => JSON.parse(text) }
}) as unknown as typeof fetch

const all = await loadReadyMades(fromDisk)
let failed = false
for (const type of ROUTE_TYPES) {
  const driver = all[type]
  if (!driver) {
    console.log(`${type}: no driver`)
    failed = true
    continue
  }
  const { entry, student } = driver
  const cells = CARS.map(car => measure(student.best, ROADS.map(seed =>
    ({ spec: { type, seed, weather: 'clear', obstacles: seed % 2 ? 'lots' : 'some' }, car }))))
  console.log(`${type}, version ${entry.version}: ${CARS.map((car, i) =>
    `${car.id} ${cells[i].finishRate * 10}/10 (${Math.round(cells[i].cleanRate * 10)} clean, ${cells[i].medianTime} s)`).join(', ')}`)
  const now = measure(student.best, releaseRuns(type))
  const honest = (Object.keys(now) as (keyof Measured)[]).every(key => now[key] === entry[key])
  console.log(`  release roads: ${JSON.stringify(now)}${honest ? '' : ', but the manifest says something else'}`)
  if (!honest || cells.some(c => c.finishRate < NEEDED)) failed = true
}
console.log(failed ? 'Failed.' : 'All drivers pass.')
process.exit(failed ? 1 : 0)
