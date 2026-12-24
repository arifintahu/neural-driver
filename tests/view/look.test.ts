import { Color } from 'three'
import { describe, expect, it } from 'vitest'
import { ROUTE_TYPES, WEATHERS } from '../../src/core/route'
import { fogOf, lookOf } from '../../src/view/look'
import { QUALITY } from '../../src/view/quality'

it('every type and weather has a look', () => {
  const seen = new Set<string>()
  for (const type of ROUTE_TYPES) for (const weather of WEATHERS) {
    const look = lookOf(type, weather)
    expect(look.plants.length).toBeGreaterThan(0)
    expect(look.sea).toBe(type === 'coast')
    expect(look.lamps).toBe(weather === 'night')
    seen.add(JSON.stringify(look))
  }
  expect(seen.size).toBe(16)
})

it('the coast in clear weather looks as before', () => {
  const look = lookOf('coast', 'clear'), fog = fogOf(look, 600)
  expect(look.sky).toMatchObject({ zenith: 0x1f66b8, horizon: 0xc4dcea })
  expect(look.sun).toEqual({ colour: 0xfff0d8, strength: 3.4, direction: [0.55, 0.62, -0.35] })
  expect(look.ambient).toEqual({ sky: 0xcfe3f2, ground: 0x6a6a4c, strength: 1.25 })
  expect(look.exposure).toBe(0.95)
  expect([fog.near, fog.far]).toEqual([180, 600])
  const before = new Color(0xcad4d9)
  for (const k of ['r', 'g', 'b'] as const) expect(Math.abs(fog.colour[k] - before[k])).toBeLessThan(0.02)
})

describe('weather', () => {
  const all = ROUTE_TYPES.flatMap(type => WEATHERS.map(weather => lookOf(type, weather)))

  it('fog never hides an obstacle inside 70 m', () => {
    for (const look of all) for (const q of Object.values(QUALITY)) {
      const { near, far } = fogOf(look, q.viewDistance)
      expect((70 - near) / (far - near)).toBeLessThan(0.6)
    }
  })

  it('fog looks the same on every quality level', () => {
    const [low, , high] = Object.values(QUALITY).map(q => fogOf(lookOf('forest', 'fog'), q.viewDistance).far)
    expect(low).toBe(high)
  })

  it('night keeps the exposure above 0.5', () => {
    for (const type of ROUTE_TYPES) expect(lookOf(type, 'night').exposure).toBeGreaterThan(0.5)
  })

  it('rain on the snow pass is snowfall', () => {
    expect(ROUTE_TYPES.map(type => lookOf(type, 'rain').falling)).toEqual(['rain', 'rain', 'rain', 'snow'])
    expect(lookOf('snow', 'rain').wet).toBe(false)
    expect(lookOf('coast', 'clear').falling).toBeNull()
  })
})
