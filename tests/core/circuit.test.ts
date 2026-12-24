import { expect, it } from 'vitest'
import { buildRoute, drawnStations, locate, type RouteSpec } from '../../src/core/route'

const circuit = (seed: number) => buildRoute({ type: 'circuit', seed, weather: 'clear', obstacles: 'none' } as RouteSpec)

it('every lap has the same x, z and height', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const r = circuit(seed)
    expect(r.lap).toBe(1500)
    expect(r.finishS - r.startS).toBe(4500)
    for (let i = 0; i + 750 < r.n; i++) {
      expect([r.x[i + 750], r.y[i + 750], r.z[i + 750]]).toEqual([r.x[i], r.y[i], r.z[i]])
    }
    expect(drawnStations(r)).toBe(751)
  }
})

it('the heading grows by one full turn a lap, without a jump', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const r = circuit(seed), turn = r.heading[750] - r.heading[0]
    expect(Math.abs(turn)).toBeCloseTo(Math.PI * 2, 6)
    expect(r.heading[1500] - r.heading[750]).toBeCloseTo(turn, 6)
    for (let i = 1; i < r.n; i++) expect(Math.abs(r.heading[i] - r.heading[i - 1])).toBeLessThan(0.12)
  }
})

it('starts on a straight', () => {
  const r = circuit(4)
  for (let i = 1; i < 25; i++) expect(Math.abs(r.heading[i] - r.heading[i - 1]) / r.ds).toBeLessThan(1 / 200)
})

it('driving on with a hint counts 3 laps', () => {
  const r = circuit(2)
  let place = locate(r, r.x[0], r.z[0], 0)
  for (let i = 1; i < r.n; i++) {
    const next = locate(r, r.x[i], r.z[i], place.i)
    expect(next.s - place.s).toBeGreaterThan(0)
    expect(next.s - place.s).toBeLessThan(4)
    place = next
  }
  expect(place.s).toBeGreaterThan(r.finishS)
  expect(locate(r, r.x[800], r.z[800], -1).i).toBe(50)
})
