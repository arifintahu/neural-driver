import { describe, expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { createDrive, driveOn, isClean, nextWarning, stepDrive, totalTime, type Drive } from '../../src/core/drive'
import { pointAt, type RouteSpec } from '../../src/core/route'
import { driveByScript } from '../../src/core/scriptedDriver'
import type { Input } from '../../src/core/vehicle'

const make = (seed: number, obstacles: RouteSpec['obstacles'] = 'none') =>
  createDrive({ type: 'coast', seed, weather: 'clear', obstacles }, CROSSOVER, true)
const input = (over: Partial<Input> = {}): Input => ({ steer: 0, throttle: 0, brake: 0, handbrake: 0, ...over })
const noKeys = { left: false, right: false, up: false, down: false, handbrake: false }

/** Puts the car on the road as if it had driven there. */
function putAt(d: Drive, s: number, offset: number, u: number, turned = 0) {
  const p = pointAt(d.route, s, offset)
  Object.assign(d.car, { x: p.x, y: p.y, z: p.z, h: p.heading + turned, u, v: 0, r: 0 })
  d.place = { ...d.place, i: Math.round(s / d.route.ds), s }
  d.roadS = s
  d.status = 'driving'
}

function run(d: Drive, seconds: number, i: Input) {
  const events = []
  for (let k = 0; k < seconds * 50; k++) { const e = stepDrive(d, i); if (e) events.push(e) }
  return events
}

it('lets a simple driver finish 20 roads cleanly', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const d = make(seed, 'some')
    for (let k = 0; k < 50 * 300 && d.status !== 'finished'; k++) stepDrive(d, driveByScript(d))
    expect(d.status, `seed ${seed}`).toBe('finished')
    expect(d.events.map(e => e.kind), `seed ${seed}`).toEqual(['finish'])
    expect(isClean(d)).toBe(true)
    expect(totalTime(d)).toBeGreaterThan(150)
    expect(totalTime(d)).toBeLessThan(230)
    expect(d.sections).toHaveLength(4)
    expect(d.sections[3]).toBeCloseTo(totalTime(d), 5)
  }
}, 60000)

it('starts the clock with the first input', () => {
  const d = make(1)
  for (let k = 0; k < 100; k++) stepDrive(d, noKeys)
  expect([d.status, d.time]).toEqual(['waiting', 0])
  stepDrive(d, { ...noKeys, up: true })
  expect(d.status).toBe('driving')
  expect(d.time).toBeCloseTo(0.02, 6)
})

describe('obstacles', () => {
  const beforeCone = (u: number) => {
    const d = make(4, 'some'), cone = d.obstacles.items[0]
    putAt(d, cone.s - 6, cone.offset, u)
    return d
  }

  it('is a crash at 50 km/h, with 3 seconds added', () => {
    const d = beforeCone(50 / 3.6)
    const events = run(d, 1, input())
    expect(events.map(e => e.kind)).toEqual(['crash'])
    expect(d.penalty).toBe(3)
    expect(d.car.u).toBe(0)
    d.status = 'finished'
    expect(isClean(d)).toBe(false)
  })

  it('is only a stop at 10 km/h', () => {
    const d = beforeCone(10 / 3.6), cone = d.obstacles.items[0]
    expect(run(d, 3, input({ throttle: 0.05 }))).toEqual([])
    expect(d.penalty).toBe(0)
    expect(d.place.s).toBeLessThan(cone.s - CROSSOVER.length / 2)
  })

  it('never puts the car back where it hits something again', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const d = make(seed, 'lots')
      for (const g of d.obstacles.groups) {
        const first = d.obstacles.items.find(o => o.group === d.obstacles.groups.indexOf(g))!
        putAt(d, first.s - 4, first.offset, 15)
        expect(run(d, 0.6, input()).map(e => e.kind)).toContain('crash')
        expect(run(d, 1, input({ throttle: 1 })), `seed ${seed}`).toEqual([])
      }
    }
  }, 60000)

  it.each([['forest', 'rocks'], ['forest', 'log'], ['snow', 'drift'], ['circuit', 'cones']] as const)(
    'hitting something at 20 km/h on the %s (%s) is a crash, and 15 m are clear afterwards', (type, kind) => {
      let found = 0
      for (let seed = 1; seed <= 10; seed++) {
        const d = createDrive({ type, seed, weather: 'clear', obstacles: 'lots' }, CROSSOVER, true)
        d.obstacles.groups.forEach((g, index) => {
          if (g.kind !== kind) return
          const first = d.obstacles.items.find(o => o.group === index)!
          putAt(d, first.s - 4, first.offset, 20 / 3.6)
          expect(run(d, 0.8, input({ throttle: 0.3 })).map(e => e.kind)).toContain('crash')
          expect(d.obstacles.items.filter(o => o.s > d.place.s - 3 && o.s < d.place.s + 15 && o.offset - o.r < -0.9)).toEqual([])
          expect(run(d, 1, input({ throttle: 1 })), `seed ${seed}`).toEqual([])
          found++
        })
      }
      expect(found).toBeGreaterThan(5)
    }, 60000)

  it('warns about what is ahead', () => {
    const d = make(4, 'some'), g = d.obstacles.groups[0]
    putAt(d, g.fromS - 90, -2, 10)
    stepDrive(d, input())
    expect(nextWarning(d)!.kind).toBe(g.kind)
    expect(nextWarning(d)!.distance).toBeCloseTo(90, 0)
    putAt(d, g.toS + 1, -2, 10)
    stepDrive(d, input())
    expect(nextWarning(d)?.distance ?? Infinity).toBeGreaterThan(0)
  })
})

describe('leaving the route', () => {
  it('puts the car back after more than 6 m of grass', () => {
    const d = make(2)
    putAt(d, 100, 0, 20, -0.8)
    const events = run(d, 1.2, input())
    expect(events.map(e => e.kind)).toEqual(['offRoute'])
    expect(Math.abs(d.place.offset)).toBeLessThan(4)
    expect(d.prev).toEqual(d.car)
  })

  it('cannot be used to skip ahead', () => {
    const d = make(2)
    putAt(d, 300, 0, 10)
    const far = pointAt(d.route, 4700, 0)
    Object.assign(d.car, { x: far.x, z: far.z })
    expect(stepDrive(d, input())!.kind).toBe('offRoute')
    expect(d.place.s).toBeLessThan(350)
    expect(d.sections).toEqual([])
  })

  it('notices driving the wrong way, which never finishes', () => {
    const d = make(2)
    putAt(d, 140, 0, 8, Math.PI)
    let warned = false, event = null
    for (let k = 0; k < 50 * 30 && !event; k++) { event = stepDrive(d, input({ throttle: 0.3 })); warned ||= d.wrongWay }
    expect(warned).toBe(true)
    expect(event!.kind).toBe('offRoute')   // ran off the start of the road
    expect(d.sections).toEqual([])
    expect(d.status).toBe('driving')
    expect(d.wrongWay).toBe(false)
  })
})

it('gives the same result for the same inputs', () => {
  const play = () => {
    const d = make(9, 'lots')
    for (let k = 0; k < 4000; k++) stepDrive(d, { ...noKeys, up: true, left: k % 130 < 20, right: k % 170 < 25 })
    return d
  }
  const a = play(), b = play()
  expect(a.car).toEqual(b.car)
  expect(a.events).toEqual(b.events)
})

it('is fast enough to train on later', () => {
  const d = make(3, 'some')
  const from = performance.now()
  for (let k = 0; k < 10000; k++) stepDrive(d, driveByScript(d))
  expect(performance.now() - from).toBeLessThan(1000)
})

describe('slow cars', () => {
  const behind = (d: Drive, gap: number, u: number, seed = 0) => {
    const t = d.traffic[seed]
    putAt(d, t.s - gap, t.lane, u)
    return t
  }

  it('is a crash to drive into one at 100 km/h', () => {
    const d = make(1, 'traffic')
    behind(d, 12, 100 / 3.6)
    expect(run(d, 1.5, input({ throttle: 0.5 })).map(e => e.kind)).toEqual(['crash'])
  })

  it('is no crash to touch one at nearly its own speed', () => {
    const d = make(1, 'traffic'), t = behind(d, 5, 16)
    let closest = Infinity
    for (let k = 0; k < 100; k++) {
      expect(stepDrive(d, input({ throttle: 0.3 }))).toBeNull()
      closest = Math.min(closest, t.s - d.place.s)
    }
    expect(closest).toBeLessThan(4.7)
    expect(closest).toBeGreaterThan(4)
    // It is held up, but not stopped.
    expect(d.car.u).toBeGreaterThan(10)
  })

  it('is a crash to turn into its side', () => {
    const d = make(1, 'traffic'), t = d.traffic[0]
    putAt(d, t.s, -t.lane, 14, t.lane > 0 ? -0.6 : 0.6)
    expect(run(d, 0.6, input())[0]?.kind).toBe('crash')
  })

  it('leaves room when the car is put back', () => {
    for (const type of ['coast', 'circuit', 'snow'] as const) {
      for (let seed = 1; seed <= 7; seed++) {
        const d = createDrive({ type, seed, weather: 'clear', obstacles: 'traffic' }, CROSSOVER, true)
        const t = d.traffic.find(t => t.lane < 0)!
        // On the circuit also right at the start line.
        if (type === 'circuit') t.s = d.route.startS + seed
        putAt(d, t.s - 1, t.lane, 25)
        stepDrive(d, input())
        expect(d.events.map(e => e.kind)).toEqual(['crash'])
        const near = d.traffic.filter(t => t.lane < 0 && t.s > d.place.s - 5 && t.s < d.place.s + 15)
        expect(near, `${type} ${seed}`).toEqual([])
        expect(run(d, 5, input({ handbrake: 1 }))).toEqual([])
      }
    }
  })

  it('belongs to one drive', () => {
    const a = make(1, 'traffic'), b = driveOn(a, CROSSOVER, false), from = b.traffic[0].s
    run(a, 1, input({ throttle: 1 }))
    expect(b.traffic[0].s).toBe(from)
  })
})
