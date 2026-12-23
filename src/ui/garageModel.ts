import { carById, CARS, type CarId, type CarSpec } from '../core/cars'
import { lerp } from '../core/math'
import type { Student } from '../core/student'
import { carInText } from './names'

export type Bar = { name: string; word: string; value: number }
export type GarageModel = { name: string; line: string; bars: Bar[]; ai: string }

const LINES: Record<CarId, string> = {
  suv: 'Planted on every surface, slow to change direction.',
  mpv: 'Long and heavy. Brake early and keep it smooth.',
  jeep: 'Climbs over almost anything. Leans hard in fast corners.',
  crossover: 'Light, quick to turn and easy to drive. A good first car.',
  track: 'Sticks to tarmac and hates everything else.'
}

const BARS: [name: string, of: (car: CarSpec) => number][] = [
  ['Tarmac grip', car => car.muTarmac],
  ['Off-road grip', car => car.muLoose],
  ['Top speed', topSpeed],
  ['Weight', car => car.mass]
]

/** `last` is the AI that practised last, on any kind of road. */
export const garageModel = (id: CarId, last: Student | null): GarageModel => ({
  name: carById(id).name, line: LINES[id], bars: BARS.map(([name, of]) => bar(name, of, id)), ai: aiLine(id, last)
})

/** In m/s: there, air and tyres take all the power. */
export function topSpeed({ power, drag, rolling }: CarSpec): number {
  let low = 0, high = 200
  for (let k = 0; k < 40; k++) {
    const v = (low + high) / 2
    if ((drag * v * v + rolling) * v < power) low = v
    else high = v
  }
  return low
}

function bar(name: string, of: (car: CarSpec) => number, id: CarId): Bar {
  const all = CARS.map(of), min = Math.min(...all)
  const value = Math.round(lerp(20, 95, (of(carById(id)) - min) / (Math.max(...all) - min)))
  const word = value > 85 ? 'Very high' : value > 65 ? 'High' : value > 45 ? 'Medium' : value > 25 ? 'Low' : 'Very low'
  return { name, word, value }
}

function aiLine(id: CarId, last: Student | null): string {
  if (!last?.bestExam) return 'Your AI has not learned anything yet.'
  // An AI without a setup is from before there were other cars.
  const car = last.setup?.car ?? 'crossover'
  return car === id
    ? 'Your AI last practised with this car.'
    : `Your AI last practised with the ${carInText(car)}. It can drive this car too, but needs practice.`
}
