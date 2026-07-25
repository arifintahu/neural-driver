import { describe, expect, it } from 'vitest'
import { buildFromCenterline, buildTrack, lateral, TRACK_HALF } from '../../src/nd/track'
import { ConeField, mulberry32 } from '../../src/nd/world'
import { CAR_RADIUS, readSensors, spawnCar, stepCar } from '../../src/nd/car'

const CFG = { beams: 16, fov: 3.4, range: 620 }

describe('spawnCar', () => {
  it('places the car on the track facing along the tangent', () => {
    const t = buildTrack('Winding')
    const rng = mulberry32(11)
    for (let i = 0; i < 50; i++) {
      const car = spawnCar(t, rng)
      expect(Math.abs(lateral(t, car.x, car.y))).toBeLessThan(TRACK_HALF)
      expect(car.speed).toBeGreaterThan(0)
      expect(car.epSteps).toBe(0)
      expect(car.epReturn).toBe(0)
    }
  })

  it('varies the start index across spawns', () => {
    const t = buildTrack('Oval')
    const rng = mulberry32(4)
    const seen = new Set<number>()
    for (let i = 0; i < 40; i++) seen.add(spawnCar(t, rng).idx)
    expect(seen.size).toBeGreaterThan(10)
  })
})

describe('readSensors', () => {
  it('returns beams + 3 values, all within range', () => {
    const t = buildTrack('Oval')
    const car = spawnCar(t, mulberry32(1))
    const obs = readSensors(t, new ConeField([]), car, CFG)
    expect(obs.length).toBe(CFG.beams + 3)
    for (let i = 0; i < CFG.beams; i++) {
      expect(obs[i]).toBeGreaterThanOrEqual(0)
      expect(obs[i]).toBeLessThanOrEqual(1)
    }
    expect(obs[CFG.beams]).toBeGreaterThanOrEqual(0)
    expect(obs[CFG.beams]).toBeLessThanOrEqual(1)
    expect(Math.abs(obs[CFG.beams + 1])).toBeLessThanOrEqual(1)
    expect(Math.abs(obs[CFG.beams + 2])).toBeLessThanOrEqual(1)
  })

  it('shortens the centre beam when a cone sits dead ahead', () => {
    const t = buildTrack('Oval')
    const car = spawnCar(t, mulberry32(2))
    const mid = Math.floor(CFG.beams / 2)
    const clear = readSensors(t, new ConeField([]), car, CFG)
    const ahead = { x: car.x + Math.cos(car.h) * 150, y: car.y + Math.sin(car.h) * 150, r: 40 }
    const blocked = readSensors(t, new ConeField([ahead]), car, CFG)
    expect(blocked[mid]).toBeLessThan(clear[mid])
  })

  it('leaves beams unchanged by a cone far off to the side', () => {
    const t = buildTrack('Oval')
    const car = spawnCar(t, mulberry32(3))
    const clear = readSensors(t, new ConeField([]), car, CFG)
    const far = { x: car.x + 3000, y: car.y + 2000, r: 40 }
    const other = readSensors(t, new ConeField([far]), car, CFG)
    for (let i = 0; i < CFG.beams; i++) expect(other[i]).toBeCloseTo(clear[i], 6)
  })

  it('reports the track-edge distance within refinement precision, not RAY_STEP granularity', () => {
    // A straight centerline gives an exact geometric answer: the boundary sits at a constant
    // perpendicular offset (TRACK_HALF) from the centerline everywhere, so a beam fired
    // straight at it has a known, exact expected distance. The pre-fix march (22-unit steps,
    // no refinement) is biased outward by up to a full RAY_STEP (measured: up to 22 units,
    // ~18% of TRACK_HALF); bisection refinement should bring that down close to zero.
    const spacing = 20, N = 400
    const c = Array.from({ length: N }, (_, i) => ({ x: i * spacing, y: 0 }))
    const t = buildFromCenterline(c, TRACK_HALF, N * spacing + 200, 1000)

    const carX = 4000
    const range = 620
    // Measured post-fix worst-case error across a sweep of lateral offsets was ~0.69 units,
    // comfortably under the ~1.5-unit bound four bisection steps guarantee on a 22-unit
    // bracket; 2 gives margin without resurrecting the old ~22-unit failure mode.
    const TOLERANCE = 2
    for (const y0 of [-100, -60, -20, 0, 20, 60, 100]) {
      const expected = TRACK_HALF - y0
      const car = { x: carX, y: y0, h: Math.PI / 2, speed: 0, idx: 0, steps: 0, prevSteer: 0, epReturn: 0, epSteps: 0, path: [] as number[] }
      const obs = readSensors(t, new ConeField([]), car, { beams: 1, fov: 0, range })
      const edge = obs[0] * range
      expect(Math.abs(edge - expected)).toBeLessThan(TOLERANCE)
    }
  })
})

describe('stepCar', () => {
  it('accelerates under throttle and decelerates under brake', () => {
    const t = buildTrack('Oval')
    const car = spawnCar(t, mulberry32(5))
    const v0 = car.speed
    stepCar(car, 0, 1, 0.02)
    expect(car.speed).toBeGreaterThan(v0)
    const v1 = car.speed
    stepCar(car, 0, -1, 0.02)
    expect(car.speed).toBeLessThan(v1)
  })

  it('never drives speed below zero', () => {
    const t = buildTrack('Oval')
    const car = spawnCar(t, mulberry32(6))
    for (let i = 0; i < 500; i++) stepCar(car, 0, -1, 0.02)
    expect(car.speed).toBe(0)
  })

  it('records the steer it was given for the next jitter penalty', () => {
    const t = buildTrack('Oval')
    const car = spawnCar(t, mulberry32(7))
    stepCar(car, 0.5, 0, 0.02)
    expect(car.prevSteer).toBeCloseTo(0.5, 6)
  })

  it('turns left and right symmetrically', () => {
    const t = buildTrack('Oval')
    const a = spawnCar(t, mulberry32(8))
    const b = spawnCar(t, mulberry32(8))
    const h0 = a.h
    stepCar(a, 1, 0, 0.02)
    stepCar(b, -1, 0, 0.02)
    expect(a.h - h0).toBeCloseTo(-(b.h - h0), 6)
  })
})

describe('CAR_RADIUS', () => {
  it('is the documented collision radius', () => {
    expect(CAR_RADIUS).toBe(22)
  })
})
