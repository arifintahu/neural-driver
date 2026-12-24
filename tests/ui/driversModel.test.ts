import { describe, expect, it } from 'vitest'
import { rng } from '../../src/core/math'
import { ROUTE_TYPES, type RouteType } from '../../src/core/route'
import { createStudent, type Student } from '../../src/core/student'
import { FIRST_CHOICE } from '../../src/game/choice'
import type { ManifestEntry, ReadyMades } from '../../src/game/readyMade'
import { driversModel, raceChoice } from '../../src/ui/driversModel'

const blank = createStudent(rng(1), 'coast')
const nobody = () => null
const tested = (score: number, time: number | null, drivesTaught = 0): Student => ({
  ...blank, drivesTaught,
  bestExam: { score, finished: 5, obstaclesPassed: 0, full: time === null ? null : { finished: true, time, setbacks: 0 } }
})
const entry = (over: Partial<ManifestEntry> = {}): ReadyMades => ({
  coast: {
    student: blank,
    entry: { route: 'coast', version: 3, date: '', file: '', finishRate: 1, cleanRate: 0.5, medianTime: 192, previous: null, ...over }
  }
})
const coast = (all: ReadyMades) => driversModel(nobody, all).readyMade[0]
const before = (medianTime: number, finishRate = 1) => ({ version: 2, finishRate, cleanRate: 0.5, medianTime })

describe('the player\'s AI', () => {
  const students: Partial<Record<RouteType, Student>> = {
    coast: tested(1, 204.4, 4), circuit: tested(0.64, null, 2), forest: { ...tested(1, 300), bestExam: { score: 1, finished: 5, obstaclesPassed: 0, full: { finished: false, time: 720, setbacks: 11 } } }
  }
  const model = driversModel(t => students[t] ?? null, {})

  it('shows the last test on every road', () => {
    expect(model.mine.map(m => [m.name, m.result])).toEqual([
      ['Coast road', 'Finishes in 3:24'], ['Grand Prix circuit', 'First mistake after 64% of the way'],
      ['Forest trail', 'Can\'t finish a whole road yet'], ['Snow pass', 'Has not driven here yet']
    ])
  })

  it('counts the taught drives of all roads', () => {
    const line = (n: number) => driversModel(t => t === 'coast' ? tested(1, 200, n) : null, {}).taught
    expect(model.taught).toBe('You have taught it with 6 of your drives.')
    expect(line(1)).toBe('You have taught it with one of your drives.')
    expect(line(0)).toBe('You have not taught it yet.')
  })
})

describe('ready-made drivers', () => {
  it('there is a card for every road, also when the driver could not be loaded', () => {
    const { readyMade } = driversModel(nobody, entry())
    expect(readyMade.map(r => [r.type, r.name, r.student !== null])).toEqual([
      ['coast', 'Coast driver', true], ['circuit', 'Circuit driver', false], ['forest', 'Trail driver', false], ['snow', 'Snow driver', false]
    ])
    expect(readyMade[1].version).toBe('This driver could not be loaded.')
  })

  it('compares with the version before it', () => {
    expect(coast(entry()).version).toBe('Version 3')
    expect(coast(entry({ previous: before(200.1) })).version).toBe('Version 3, 4% faster than version 2')
    expect(coast(entry({ previous: before(193) })).version).toBe('Version 3, a little faster than version 2')
    expect(coast(entry({ previous: before(150, 0.8) })).version).toBe('Version 3, finishes more often than version 2')
  })

  it('says how many test roads it finished', () => {
    expect(coast(entry({ finishRate: 79 / 80 })).result).toBe('Finished 79 of 80 test roads')
  })
})

it('a race takes the driver\'s road and keeps the rest, but never slow cars', () => {
  const c = { ...FIRST_CHOICE, car: 'suv' as const, route: { ...FIRST_CHOICE.route, weather: 'fog' as const, obstacles: 'traffic' as const } }
  for (const type of ROUTE_TYPES) expect(raceChoice(c, type)).toEqual({ ...c, route: { ...c.route, type, obstacles: 'some' } })
  expect(raceChoice(FIRST_CHOICE, 'snow').route.obstacles).toBe(FIRST_CHOICE.route.obstacles)
})
