import { describe, expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { buildRoute, type RouteType } from '../../src/core/route'
import { gripOn, surfaceAt, type Surface } from '../../src/core/surface'

const road = (type: RouteType) => buildRoute({ type, seed: 3, weather: 'clear', obstacles: 'none' })
const { muTarmac, muLoose } = CROSSOVER

describe('surfaceAt', () => {
  it.each([
    ['coast', [[0, 'tarmac'], [4, 'tarmac'], [-4, 'tarmac'], [4.1, 'grass'], [-9, 'grass']]],
    ['circuit', [[5, 'tarmac'], [-5.5, 'kerb'], [6, 'kerb'], [6.1, 'gravel'], [-9, 'gravel']]],
    ['forest', [[-3.5, 'dirt'], [3.6, 'grass']]],
    ['snow', [[0, 'snow'], [9, 'snow']]]
  ] as const)('%s', (type, places) => {
    const r = road(type)
    for (const [offset, surface] of places) expect(surfaceAt(r, 100, offset)).toBe(surface)
  })

  it('is icy only on the road, inside a patch', () => {
    const r = road('snow'), [from, to] = r.ice[0], middle = (from + to) / 2
    expect(surfaceAt(r, middle, 0)).toBe('ice')
    expect(surfaceAt(r, middle, -4)).toBe('ice')
    expect(surfaceAt(r, middle, 4.1)).toBe('snow')
    expect(surfaceAt(r, from - 1, 0)).toBe('snow')
    expect(surfaceAt(r, to + 1, 0)).toBe('snow')
  })
})

describe('gripOn', () => {
  it.each<[Surface, number, number, boolean]>([
    ['tarmac', muTarmac, 0.75, false], ['kerb', muTarmac * 0.9, 0.75, false],
    ['gravel', muLoose * 0.8, 1, true], ['grass', muLoose, 1, true], ['dirt', muLoose, 0.75, true],
    ['snow', muLoose * 0.6, 1, true], ['ice', muLoose * 0.36, 1, true]
  ])('%s', (surface, mu, rain, loose) => {
    for (const weather of ['clear', 'fog', 'night'] as const) {
      expect(gripOn(surface, CROSSOVER, weather)).toEqual({ mu: expect.closeTo(mu, 9), loose })
    }
    expect(gripOn(surface, CROSSOVER, 'rain')).toEqual({ mu: expect.closeTo(mu * rain, 9), loose })
  })
})
