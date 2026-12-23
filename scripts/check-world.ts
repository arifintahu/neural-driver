// Checks that every road can be driven: obstacles always leave a gap, and a simple driver finishes with every car.
// Run with `npm run check:world`.

import { CARS } from '../src/core/cars'
import { createDrive, stepDrive } from '../src/core/drive'
import { MIN_GAP, narrowestGap, placeObstacles } from '../src/core/obstacles'
import { buildRoute, ROUTE_TYPES } from '../src/core/route'
import { driveByScript } from '../src/core/scriptedDriver'

const ROADS = 200, DRIVES = 20, LONGEST = 720
let failed = false

for (const type of ROUTE_TYPES) {
  let narrowest = Infinity
  for (let seed = 1; seed <= ROADS; seed++) {
    const route = buildRoute({ type, seed, weather: 'clear', obstacles: 'lots' })
    narrowest = Math.min(narrowest, narrowestGap(route, placeObstacles(route).items))
  }
  if (narrowest < MIN_GAP) failed = true
  console.log(`${type}: the narrowest gap on ${ROADS} roads is ${narrowest.toFixed(2)} m. Needed: ${MIN_GAP}.`)

  for (const car of CARS) {
    const times: number[] = []
    for (let seed = 1; seed <= DRIVES; seed++) {
      const d = createDrive({ type, seed, weather: 'clear', obstacles: 'none' }, car, false)
      while (d.status !== 'finished' && d.time < LONGEST && !d.events.length) stepDrive(d, driveByScript(d))
      if (d.status === 'finished' && d.penalty === 0) times.push(d.time)
      else console.log(`  seed ${seed}: ${d.events[0]?.kind ?? 'too slow'} at ${d.place.s.toFixed(0)} m`)
    }
    if (times.length < DRIVES) failed = true
    times.sort((a, b) => a - b)
    console.log(`${type}, ${car.name}: ${times.length} of ${DRIVES}, median ${times[times.length >> 1]?.toFixed(0)} s`)
  }
}
if (failed) throw new Error('Not every road can be driven.')
