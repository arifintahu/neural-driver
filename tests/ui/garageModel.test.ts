import { expect, it } from 'vitest'
import { CARS, type CarId } from '../../src/core/cars'
import { rng } from '../../src/core/math'
import { createStudent, type Student } from '../../src/core/student'
import { garageModel, topSpeed } from '../../src/ui/garageModel'
import { DEFAULT_SENSORS } from '../../src/core/sensors'

const blank = createStudent(rng(1), 'coast')
const practisedWith = (car: CarId): Student => ({
  ...blank, bestExam: { score: 0.5, finished: 0, obstaclesPassed: 0, full: null },
  setup: { type: 'coast', weather: 'clear', obstacles: 'some', car, sensors: DEFAULT_SENSORS }
})
const bars = (car: CarId) => Object.fromEntries(garageModel(car, null).bars.map(b => [b.name, b]))

it('describes every car', () => {
  expect(CARS.map(({ id }) => garageModel(id, null).line)).toEqual([
    'Planted on every surface, slow to change direction.',
    'Long and heavy. Brake early and keep it smooth.',
    'Climbs over almost anything. Leans hard in fast corners.',
    'Light, quick to turn and easy to drive. A good first car.',
    'Sticks to tarmac and hates everything else.'
  ])
  expect(garageModel('track', null).name).toBe('Track car')
  expect(garageModel('jeep', null).name).toBe('Off-roader')
})

it('gives the lowest car 20 and the highest 95 in every bar', () => {
  const all = CARS.map(({ id }) => garageModel(id, null).bars)
  expect(all[0].map(b => b.name)).toEqual(['Tarmac grip', 'Off-road grip', 'Top speed', 'Weight'])
  for (let k = 0; k < 4; k++) {
    const values = all.map(b => b[k].value)
    expect(Math.min(...values)).toBe(20)
    expect(Math.max(...values)).toBe(95)
  }
})

it('the track car has the highest tarmac grip and the lowest off-road grip', () => {
  expect(bars('track')['Tarmac grip']).toMatchObject({ value: 95, word: 'Very high' })
  expect(bars('track')['Off-road grip']).toMatchObject({ value: 20, word: 'Very low' })
  expect(bars('jeep')['Off-road grip'].value).toBe(95)
  expect(bars('suv').Weight.value).toBe(95)
})

it('finds the speed at which the drag eats all the power', () => {
  const [car] = CARS, v = topSpeed(car)
  expect(car.power / v).toBeCloseTo(car.drag * v * v + car.rolling, 0)
})

it('says what the AI knows about this car', () => {
  expect(garageModel('jeep', null).ai).toBe('Your AI has not learned anything yet.')
  expect(garageModel('jeep', blank).ai).toBe('Your AI has not learned anything yet.')
  expect(garageModel('jeep', practisedWith('jeep')).ai).toBe('Your AI last practised with this car.')
  expect(garageModel('jeep', practisedWith('crossover')).ai)
    .toBe('Your AI last practised with the crossover. It can drive this car too, but needs practice.')
  expect(garageModel('jeep', practisedWith('suv')).ai).toContain('with the SUV.')
})
