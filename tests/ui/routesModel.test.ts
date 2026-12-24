import { expect, it } from 'vitest'
import { rng } from '../../src/core/math'
import { ROUTE_TYPES, type RouteSpec } from '../../src/core/route'
import { DEFAULT_SENSORS } from '../../src/core/sensors'
import { createStudent, type Student } from '../../src/core/student'
import { setupOf, type Choice } from '../../src/game/choice'
import { garageModel } from '../../src/ui/garageModel'
import { routesModel } from '../../src/ui/routesModel'

const pick = (route: Partial<RouteSpec> = {}, car: Choice['car'] = 'crossover'): Choice =>
  ({ car, route: { type: 'coast', seed: 4182, weather: 'clear', obstacles: 'some', ...route }, sensors: DEFAULT_SENSORS })
const blank = createStudent(rng(1), 'coast')
const tested = (score: number, time?: number): Student => ({
  ...blank, setup: setupOf(pick()),
  bestExam: { score, finished: 0, obstaclesPassed: 0, full: time ? { finished: true, time, setbacks: 0 } : null }
})

it('describes the four kinds of road', () => {
  const { panels } = routesModel(pick({ type: 'forest' }), blank)
  expect(panels.map(p => p.type)).toEqual(ROUTE_TYPES)
  expect(panels.map(p => p.on)).toEqual([false, false, true, false])
  expect(panels.map(p => [p.name, p.line, p.facts])).toEqual([
    ['Coast road', 'Fast bends above the sea, with roadworks to dodge.', '5 km, tarmac, best with the crossover'],
    ['Grand Prix circuit', 'Kerbs, gravel traps and a full grandstand.', '3 laps of 1.5 km, tarmac, best with the track car'],
    ['Forest trail', 'Loose dirt, rocks and fallen logs under the pines.', '3.5 km, dirt, best with the off-roader'],
    ['Snow pass', 'Icy ruts and very little grip. Brake twice as early.', '4.5 km, snow and ice, best with the off-roader']
  ])
})

it('says snowfall instead of rain on the snow pass', () => {
  const names = (type: RouteSpec['type']) => routesModel(pick({ type }), blank).weather.map(w => w.name)
  expect(names('coast')).toEqual(['Clear', 'Rain', 'Fog', 'Night'])
  expect(names('snow')).toEqual(['Clear', 'Snowfall', 'Fog', 'Night'])
})

it('offers slow cars everywhere but in the forest', () => {
  const names = (type: RouteSpec['type']) => routesModel(pick({ type }), blank).obstacles.map(o => o.name)
  for (const type of ['coast', 'circuit', 'snow'] as const) expect(names(type)).toEqual(['None', 'Some', 'Lots', 'Slow cars'])
  expect(names('forest')).toEqual(['None', 'Some', 'Lots'])
})

it('names the layout', () => {
  expect(routesModel(pick(), blank).layout).toBe('Layout 4182')
})

it('says how the AI does here', () => {
  const ai = (s: Student, c = pick()) => routesModel(c, s).ai
  expect(ai(blank)).toBe('Your AI has not driven here yet. Drive this road, then teach it.')
  expect(ai(tested(0.71))).toBe('Your AI gets 71% of the way.')
  expect(ai(tested(1))).toBe('Your AI gets 99% of the way.')
  expect(ai(tested(1, 204))).toBe('Your AI finishes this kind of road in 3:24.')
  const untried = (what: string) => `Your AI has not tried ${what} yet. Practise once to find out how it does.`
  const noRadar = { ...DEFAULT_SENSORS, radar: false }
  expect(ai(tested(1, 204), pick({}, 'jeep'))).toBe(untried('this car'))
  expect(ai(tested(1, 204), pick({ weather: 'fog' }))).toBe(untried('this weather'))
  expect(ai(tested(1, 204), pick({ obstacles: 'traffic' }))).toBe(untried('these obstacles'))
  expect(ai(tested(1, 204), { ...pick(), sensors: noRadar })).toBe(untried('these sensors'))
  expect(ai(tested(1, 204), { ...pick({ weather: 'fog' }), sensors: noRadar })).toBe(untried('this setup'))
  const old = tested(1, 204)
  expect(ai({ ...old, setup: { ...old.setup!, sensors: null } })).toBe(untried('these sensors'))
  expect(ai(tested(1, 204), pick({ seed: 7 }))).toBe('Your AI finishes this kind of road in 3:24.')
})

it('only an AI that has learned something can be watched', () => {
  expect(routesModel(pick(), blank).canWatch).toBe(false)
  expect(routesModel(pick(), tested(0.1)).canWatch).toBe(true)
})

it('uses no research words', () => {
  const text = JSON.stringify([routesModel(pick(), blank), routesModel(pick({}, 'jeep'), tested(0.4)), garageModel('suv', blank)])
  expect(text).not.toMatch(/PPO|policy|reward|epoch|weights|gradient|neural net/i)
})
