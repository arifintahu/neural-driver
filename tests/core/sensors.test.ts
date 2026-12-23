import { describe, expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { createDrive, driveOn, stepDrive, type Drive } from '../../src/core/drive'
import type { Obstacle } from '../../src/core/obstacles'
import { locate, pointAt, WEATHERS, type RouteSpec, type Weather } from '../../src/core/route'
import { driveByScript } from '../../src/core/scriptedDriver'
import {
  activeNumbers, DEFAULT_SENSORS, INPUTS, isSensors, maskInputs, radarTarget, readInputs, sameSensors, SENSOR_IDS, type Sensors
} from '../../src/core/sensors'
import clearInputs from './fixtures/clear-inputs.json'

const RANGE = 35, rad = (deg: number) => deg * Math.PI / 180
const make = (seed = 1, obstacles: RouteSpec['obstacles'] = 'none', weather: Weather = 'clear') =>
  createDrive({ type: 'coast', seed, weather, obstacles }, CROSSOVER, false)

function putAt(d: Drive, s: number, offset: number) {
  const p = pointAt(d.route, s, offset)
  Object.assign(d.car, { x: p.x, z: p.z, h: p.heading })
  d.place = locate(d.route, p.x, p.z, Math.round(s / d.route.ds))
}

/** Adds a cone at a distance and an angle to the left of the car's nose. */
function addCone(d: Drive, distance: number, left: number) {
  const a = d.car.h + left, x = d.car.x + Math.sin(a) * distance, z = d.car.z + Math.cos(a) * distance
  const { s, offset } = locate(d.route, x, z, -1)
  d.obstacles.items.push({ kind: 'cone', x, y: 0, z, r: 0.3, s, offset, heading: 0, group: 0 } satisfies Obstacle)
}

it('measures the road edges', () => {
  const d = make()
  putAt(d, 60, -2)
  const o = readInputs(d)
  expect(o[1]).toBeCloseTo(2 / Math.sin(rad(84.5)) / RANGE, 2)
  expect(o[7]).toBeCloseTo(2 / Math.sin(rad(6.5)) / RANGE, 2)
  expect(o[8]).toBe(1)
  expect(o[14]).toBeCloseTo(6 / Math.sin(rad(84.5)) / RANGE, 2)
})

it('sees a cone ahead but not one behind', () => {
  const d = make()
  putAt(d, 60, -2)
  const before = readInputs(d)
  addCone(d, 20, Math.PI)
  expect(readInputs(d)).toEqual(before)
  addCone(d, 20, rad(-6.5))
  expect(readInputs(d)[8]).toBeCloseTo((20 - 0.3) / RANGE, 2)
})

it('describes the car', () => {
  const d = make()
  d.car.u = 20
  const o = readInputs(d)
  expect(o[30]).toBeCloseTo(0.5, 5)
  expect(o[31]).toBeCloseTo(0.6, 5)
  expect(o[32]).toBeCloseTo(0.95, 5)
  expect(o[33]).toBeCloseTo(0.55, 5)
  expect(o[34]).toBeCloseTo(0.5, 5)
})

it('always sends 35 finite numbers in -1..1', () => {
  const check = (d: Drive) => {
    const o = readInputs(d)
    expect(o).toHaveLength(INPUTS)
    expect(o.every(v => Number.isFinite(v) && Math.abs(v) <= 1)).toBe(true)
  }
  for (const weather of WEATHERS) for (const obstacles of ['some', 'traffic'] as const) {
    const d = make(1, obstacles, weather)
    for (let k = 0; d.status !== 'finished' && k < 6000; k++) {
      if (k % 25 === 0) check(d)
      stepDrive(d, driveByScript(d))
    }
    check(d)
    putAt(d, 60, 9)
    check(d)
    expect(readInputs(d)[5]).toBe(0)
  }
})

it('has not changed in clear weather, because saved AIs depend on it', () => {
  const roads = new Map([1, 3].map(seed => [seed, make(seed, 'some')]))
  clearInputs.forEach(({ seed, at: [s, offset, turned], inputs }, k) => {
    const d = driveOn(roads.get(seed)!, CROSSOVER, false, s, offset, turned)
    d.car.u = 2 * (k % 10)
    const now = maskInputs(readInputs(d), DEFAULT_SENSORS)
    now.forEach((v, i) => expect(v, `place ${k}, number ${i}`).toBeCloseTo(inputs[i], 5))
  })
})

it('knows which way the road bends and which way the car points', () => {
  const d = make(), { heading } = d.route
  const change = (i: number) => heading[i + 25] - heading[i]
  const stations = Array.from({ length: 2400 }, (_, i) => i)
  const right = stations.find(i => change(i) < -0.3)!, left = stations.find(i => change(i) > 0.3)!
  putAt(d, right * 2, -2)
  expect(readInputs(d)[17]).toBeLessThan(-0.2)
  putAt(d, left * 2, -2)
  expect(readInputs(d)[17]).toBeGreaterThan(0.2)
  // Turned to the left of the road, so the road goes to the right.
  d.car.h += 0.4
  expect(readInputs(d)[16]).toBeCloseTo(-0.5, 1)
})

/** Puts the first slow car at a distance ahead of the player's, in the lane on that side, on a straight stretch. */
function slowCarAhead(d: Drive, distance: number, side: 'left' | 'right') {
  const t = d.traffic[0]
  d.traffic.splice(1)
  const lane = side === 'left' ? -2 : 2
  const at = pointAt(d.route, d.place.s + distance, lane)
  Object.assign(t, { ...at, s: d.place.s + distance, lane })
  t.parts.forEach((p, k) => Object.assign(p, pointAt(d.route, t.s + (k - 1) * 1.4, lane), { s: t.s + (k - 1) * 1.4 }))
  return t
}
// The first 150 m of the coast road are straight.
const onStraight = (weather: Weather = 'clear', obstacles: RouteSpec['obstacles'] = 'traffic') => {
  const d = make(1, obstacles, weather)
  putAt(d, 40, -2)
  return d
}

describe('lidar', () => {
  it('sees a slow car', () => {
    const d = onStraight()
    slowCarAhead(d, 20, 'left')
    expect(Math.min(...readInputs(d).slice(7, 9)) * RANGE).toBeCloseTo(20 - 1.4 - 0.95, 0)
  })

  it('reaches 10 m in fog and 25 m in rain', () => {
    const seen = (weather: Weather, distance: number) => {
      const d = onStraight(weather, 'none')
      addCone(d, distance, rad(-6.5))
      return readInputs(d)[8]
    }
    expect(seen('fog', 15)).toBe(1)
    expect(seen('fog', 8) * RANGE).toBeCloseTo(7.7, 1)
    expect(seen('rain', 30)).toBe(1)
    expect(Math.abs(seen('rain', 20) * RANGE / 19.7 - 1)).toBeLessThan(0.051)
    expect(seen('night', 30) * RANGE).toBeCloseTo(29.7, 1)
  })
})

describe('camera', () => {
  const bendAt = (distance: number, weather: Weather) => {
    const d = make(1, 'none', weather), { heading } = d.route
    let i = 60
    while (Math.abs(heading[i + 1] - heading[i]) < 0.01) i++
    putAt(d, i * 2 - distance, -2)
    return readInputs(d)[17]
  }

  it('sees a bend up to 50 m away, and in fog up to 25 m', () => {
    expect(Math.abs(bendAt(40, 'clear'))).toBeGreaterThan(0.05)
    expect(Math.abs(bendAt(40, 'fog'))).toBeLessThan(0.02)
    expect(Math.abs(bendAt(10, 'fog'))).toBeGreaterThan(0.05)
  })

  it('is noisy at night and in rain, but the same for the same step', () => {
    for (const weather of ['night', 'rain'] as const) {
      const d = onStraight(weather, 'none'), exact = readInputs(onStraight('clear', 'none'))
      const seen = Array.from({ length: 200 }, (_, k) => { d.steps = k; return readInputs(d) })
      for (const [i, most] of [[16, 0.06], [17, 0.1]] as const) {
        const errors = seen.map(o => o[i] - exact[i])
        expect(Math.max(...errors)).toBeGreaterThan(most * 0.8)
        expect(Math.min(...errors)).toBeLessThan(-most * 0.8)
        expect(Math.max(...errors.map(Math.abs))).toBeLessThanOrEqual(most + 1e-6)
        expect(Math.abs(errors.reduce((a, b) => a + b) / 200)).toBeLessThan(most * 0.2)
      }
      d.steps = 7
      expect(readInputs(d)).toEqual(seen[7])
    }
  })
})

describe('radar', () => {
  it('gives the distance of a slow car and which side it is on', () => {
    for (const weather of WEATHERS) {
      const d = onStraight(weather)
      slowCarAhead(d, 60, 'left')
      expect(readInputs(d)[18] * 70).toBeCloseTo(60, 0)
      expect(readInputs(d)[19]).toBeCloseTo(0, 5)
      const t = slowCarAhead(d, 60, 'right')
      expect(readInputs(d)[19]).toBeCloseTo(1, 5)
      expect(radarTarget(d)?.car).toBe(t)
    }
  })

  it('picks the nearest one', () => {
    const d = onStraight()
    const [far, near] = d.traffic
    slowCarAhead(d, 50, 'left')
    d.traffic.push(near)
    Object.assign(near, pointAt(d.route, 70, 2), { s: 70, lane: 2 })
    expect(far.s).toBe(90)
    expect(radarTarget(d)?.car).toBe(near)
  })

  it('misses one that is too far away, behind or to the side', () => {
    const nothing = (d: Drive) => expect(Array.from(readInputs(d).slice(18, 20))).toEqual([1, 0])
    const far = onStraight()
    slowCarAhead(far, 72, 'left')
    nothing(far)
    const behind = onStraight()
    slowCarAhead(behind, -20, 'left')
    nothing(behind)
    const side = onStraight()
    slowCarAhead(side, 30, 'left')
    side.car.h += rad(15)
    nothing(side)
  })

  it('does not see cones', () => {
    const d = onStraight('clear', 'none')
    addCone(d, 20, 0)
    expect(readInputs(d)[18]).toBe(1)
  })
})

describe('close range', () => {
  const beside = (metres: number, weather: Weather = 'clear') => {
    const d = onStraight(weather, 'none'), a = rad(-72)
    // From the body to the cone, along the third ray, which looks 72 degrees to the right.
    const body = d.spec.width / 2 / Math.sin(rad(72))
    addCone(d, body + metres + 0.3, a)
    return readInputs(d)[22] * 5
  }

  it('measures from the body of the car', () => {
    expect(beside(2)).toBeCloseTo(2, 2)
    expect(beside(2, 'rain')).toBeCloseTo(2, 2)
    expect(beside(2, 'fog')).toBeCloseTo(2, 2)
  })

  it('goes clockwise from the nose', () => {
    const d = onStraight('clear', 'none')
    addCone(d, 5, 0)
    addCone(d, 3, rad(108))
    const seen = Array.from(readInputs(d).slice(20, 30))
    expect(seen[0] * 5).toBeCloseTo(5 - d.spec.length / 2 - 0.3, 2)
    expect(seen[7]).toBeLessThan(seen[3])
  })

  it('sees nothing further than 5 m', () => {
    expect(beside(6)).toBe(5)
  })
})

describe('sensors that are off', () => {
  const on = (...ids: (typeof SENSOR_IDS)[number][]) =>
    Object.fromEntries(SENSOR_IDS.map(id => [id, ids.includes(id)])) as Sensors
  const PLACES = { lidar: [0, 16], camera: [16, 18], radar: [18, 20], close: [20, 30] } as const

  it('send nothing seen', () => {
    const all = Float32Array.from({ length: INPUTS }, () => 0.5)
    for (const id of SENSOR_IDS) {
      const seen = maskInputs(all.slice(), on(...SENSOR_IDS.filter(other => other !== id)))
      const [from, to] = PLACES[id]
      const empty = { lidar: Array(16).fill(1), camera: [0, 0], radar: [1, 0], close: Array(10).fill(1) }[id]
      expect(Array.from(seen.slice(from, to)), id).toEqual(empty)
      expect([...seen.slice(0, from), ...seen.slice(to)].every(v => v === 0.5), id).toBe(true)
    }
  })

  it('are not counted', () => {
    expect(activeNumbers(DEFAULT_SENSORS)).toBe(25)
    expect(activeNumbers(on())).toBe(5)
    expect(activeNumbers(on(...SENSOR_IDS))).toBe(35)
  })

  it('are compared and checked', () => {
    expect(sameSensors(DEFAULT_SENSORS, on('radar', 'camera', 'lidar'))).toBe(true)
    expect(sameSensors(DEFAULT_SENSORS, on('camera', 'lidar'))).toBe(false)
    expect(isSensors(DEFAULT_SENSORS)).toBe(true)
    for (const wrong of ['all', null, undefined, {}, { ...DEFAULT_SENSORS, radar: 1 }]) expect(isSensors(wrong)).toBe(false)
  })
})
