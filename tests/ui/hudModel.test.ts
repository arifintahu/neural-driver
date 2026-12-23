import { beforeEach, expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { createDrive, resetCar, type Drive } from '../../src/core/drive'
import { locate, pointAt } from '../../src/core/route'
import { hudModel } from '../../src/ui/hudModel'

let d: Drive
beforeEach(() => {
  d = createDrive({ type: 'coast', seed: 3, weather: 'clear', obstacles: 'some' }, CROSSOVER, true)
  d.status = 'driving'
})
const moveTo = (s: number) => {
  const p = pointAt(d.route, s, -2)
  d.place = locate(d.route, p.x, p.z, -1)
}
const group = (kind: 'cones' | 'roadworks') => d.obstacles.groups.find(g => g.kind === kind)!

it('shows whole km/h, never negative', () => {
  d.car.u = 23.4
  expect(hudModel(d).speed).toBe(84)
  d.car.u = -0.2
  expect(hudModel(d).speed).toBe(1)
  d.car.u = -0.01
  expect(Object.is(hudModel(d).speed, 0)).toBe(true)
})

it('shows progress between the start and the finish', () => {
  expect(hudModel(d).progress).toBeCloseTo(0, 2)
  moveTo((d.route.startS + d.route.finishS) / 2)
  expect(hudModel(d).progress).toBeCloseTo(0.5, 2)
  moveTo(d.route.length)
  expect(hudModel(d).progress).toBe(1)
})

it('includes penalties in the time', () => {
  d.time = 69.44
  d.penalty = 3
  expect(hudModel(d).time).toBe('1:12.4')
})

it('warns about roadworks and cones in steps of 10 m', () => {
  moveTo(group('roadworks').fromS - 88)
  expect(hudModel(d).notice).toEqual({ title: 'Roadworks, 90 m', detail: 'Keep left' })
  moveTo(group('cones').fromS - 58)
  expect(hudModel(d).notice).toEqual({ title: 'Cones, 60 m', detail: 'Keep left' })
})

it('drops the distance once the car is there', () => {
  moveTo(group('roadworks').fromS + 5)
  expect(hudModel(d).notice).toEqual({ title: 'Roadworks', detail: 'Keep left' })
})

it('puts the most urgent notice first', () => {
  moveTo(group('roadworks').fromS - 88)
  d.wrongWay = true
  expect(hudModel(d).notice).toEqual({ title: 'Wrong way', detail: 'Turn around' })
  d.time = 40
  resetCar(d, 'crash')
  d.wrongWay = true
  expect(hudModel(d).notice).toEqual({ title: 'Back on the road', detail: '3 seconds added' })
  d.time = 42.1
  expect(hudModel(d).notice?.title).toBe('Wrong way')
})

it('is clean until a crash or too much grass', () => {
  expect(hudModel(d).clean).toBe(true)
  d.steps = 100
  d.stepsOnRoad = 90
  expect(hudModel(d).clean).toBe(false)
  d.stepsOnRoad = 100
  resetCar(d, 'reset')
  expect(hudModel(d).clean).toBe(false)
})

it('says when the AI is stuck, before anything else', () => {
  d.wrongWay = true
  expect(hudModel(d, true).notice).toEqual({ title: 'Your AI is stuck here', detail: 'Press T to take the wheel.' })
})

it('is not a clean drive once the AI had the wheel', () => {
  expect(hudModel(d).clean).toBe(true)
  d.swapped = true
  expect(hudModel(d).clean).toBe(false)
})

it.each([
  ['forest', 'rocks', 'Rocks'], ['forest', 'log', 'Fallen log'], ['snow', 'drift', 'Snowdrift'], ['circuit', 'cones', 'Cones']
] as const)('on the %s warns about %s', (type, kind, name) => {
  let seed = 1
  const make = () => createDrive({ type, seed, weather: 'clear', obstacles: 'lots' }, CROSSOVER, true)
  let drive = make()
  while (seed < 20 && !drive.obstacles.groups.some(g => g.kind === kind)) { seed++; drive = make() }
  drive.status = 'driving'
  drive.place = { ...drive.place, s: drive.obstacles.groups.find(g => g.kind === kind)!.fromS - 58 }
  expect(hudModel(drive).notice).toEqual({ title: `${name}, 60 m`, detail: 'Keep left' })
})

it('shows the lap on a circuit only', () => {
  expect(hudModel(d)).toMatchObject({ route: 'Coast road', lap: null })
  const c = createDrive({ type: 'circuit', seed: 3, weather: 'clear', obstacles: 'none' }, CROSSOVER, true)
  const at = (s: number) => {
    c.place = { ...c.place, s: c.route.startS + s }
    return hudModel(c).lap
  }
  expect([0, 1499, 1501, 3100, 4500, 4520].map(at)).toEqual(['Lap 1 of 3', 'Lap 1 of 3', 'Lap 2 of 3', 'Lap 3 of 3', 'Lap 3 of 3', 'Lap 3 of 3'])
})

it('says on which side to pass a slow car', () => {
  const t = createDrive({ type: 'coast', seed: 3, weather: 'clear', obstacles: 'traffic' }, CROSSOVER, true)
  t.status = 'driving'
  const sides = new Set<string>()
  for (const car of t.traffic) {
    t.place = { ...t.place, s: car.s - 58 }
    const side = car.lane > 0 ? 'left' : 'right'
    sides.add(side)
    expect(hudModel(t).notice).toEqual({ title: 'Slow car, 60 m', detail: `Pass on the ${side}` })
  }
  expect(sides.size).toBe(2)
  t.place = { ...t.place, s: t.traffic[0].s - 125 }
  expect(hudModel(t).notice).toBeNull()
  t.place = { ...t.place, s: t.traffic[t.traffic.length - 1].s + 1 }
  expect(hudModel(t).notice).toBeNull()
})
