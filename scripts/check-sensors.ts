// Checks what the sensors are for, among slow cars: radar helps in fog, and the AI learns to overtake.
// Run with `npm run check:sensors`. Takes about half an hour. With `-- fog`, `-- clear` or `-- others` it runs one part.

import { carById } from '../src/core/cars'
import { createDrive, stepDrive } from '../src/core/drive'
import { createPilot, type Weights } from '../src/core/pilot'
import type { Setup } from '../src/core/practice'
import { DEFAULT_SENSORS } from '../src/core/sensors'
import type { SlowCar } from '../src/core/traffic'
import { cleanDrive, mean, percent, train } from './lessons'

const LESSONS = 20, SEEDS = [1, 2, 3, 4, 5], NEEDED = 4
const ROADS = Array.from({ length: 30 }, (_, i) => 3000 + i), SECONDS = 90
const COAST: Setup = { type: 'coast', weather: 'clear', obstacles: 'traffic', car: 'crossover', sensors: DEFAULT_SENSORS }

const taught = (seed: number, setup: Setup) => train(seed, cleanDrive(1000 + 10 * seed, setup), true, LESSONS, setup)

/** Drives on roads that were never practised, and counts the slow cars that were hit and overtaken. */
function meetSlowCars(w: Weights, { type, weather, obstacles, car, sensors }: Setup) {
  const pilot = createPilot(w, sensors)
  let hit = 0, passed = 0
  for (const seed of ROADS) {
    const d = createDrive({ type, seed, weather, obstacles }, carById(car), false), behind = new Set<SlowCar>()
    while (d.status !== 'finished' && d.steps < SECONDS * 50) {
      const { s } = d.place, ahead = d.traffic.filter(t => t.s > s)
      const event = stepDrive(d, pilot(d))
      if (event?.kind === 'crash' && ahead.some(t => t.s < s + 10)) hit++
      if (!event) for (const t of ahead) if (t.s <= d.place.s && t.s > d.place.s - 10) behind.add(t)
    }
    passed += behind.size
  }
  return { hit, passed, share: hit / (hit + passed) }
}

function checkFog() {
  const sum = { with: { hit: 0, met: 0 }, without: { hit: 0, met: 0 } }
  let better = 0
  for (const seed of SEEDS) {
    const [radar, none] = [true, false].map(radar => {
      const setup: Setup = { ...COAST, weather: 'fog', sensors: { ...DEFAULT_SENSORS, radar } }
      const { hit, passed, share } = meetSlowCars(taught(seed, setup).best, setup), all = sum[radar ? 'with' : 'without']
      console.log(`  ${radar ? 'with' : 'without'} radar: hit ${hit} slow cars, overtook ${passed}, ${percent(share)} hit`)
      all.hit += hit
      all.met += hit + passed
      return share
    })
    if (radar < none) better++
  }
  const [radar, none] = [sum.with, sum.without].map(({ hit, met }) => hit / met)
  console.log(`In fog the AI hit ${percent(radar)} of the slow cars with radar and ${percent(none)} without.`
    + ` Radar was better in ${better} of ${SEEDS.length} seeds. Needed: half as many, and ${NEEDED}.`)
  if (radar > none / 2 || better < NEEDED) throw new Error('Radar does not help enough in fog.')
}

function checkClear() {
  const scores = SEEDS.map(seed => mean(taught(seed, COAST).scores.slice(-10)))
  console.log(`Slow cars on the coast, mean of the last 10 lessons: ${scores.map(percent).join(', ')}. Needed: 65% in ${NEEDED}.`)
  if (scores.filter(score => score >= 0.65).length < NEEDED) throw new Error('The AI does not learn to overtake.')
}

function checkOthers() {
  for (const [type, car] of [['circuit', 'track'], ['snow', 'suv']] as const) {
    const scores = SEEDS.slice(0, 3).map(seed => mean(taught(seed, { ...COAST, type, car }).scores.slice(-10)))
    console.log(`Slow cars on the ${type}, mean of the last 10 lessons: ${scores.map(percent).join(', ')}. Needed: 50% in 2.`)
    if (scores.filter(score => score >= 0.5).length < 2) throw new Error(`The AI does not learn to overtake on the ${type}.`)
  }
}

const parts = { fog: checkFog, clear: checkClear, others: checkOthers }
const chosen = process.argv.slice(2).find(arg => arg in parts) as keyof typeof parts | undefined
for (const run of chosen ? [parts[chosen]] : Object.values(parts)) run()
