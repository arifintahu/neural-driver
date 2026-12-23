import { describe, expect, it } from 'vitest'
import { carById, CROSSOVER } from '../../src/core/cars'
import { createDrive, DT, type Drive } from '../../src/core/drive'
import { createKeyboardPlayer, recordDrive } from '../../src/core/keyboardPlayer'
import { rng } from '../../src/core/math'
import { createNets, isUsable, weightsOf } from '../../src/core/pilot'
import { createPractice, HOLD, progressReward, pullAfter, startSomewhere } from '../../src/core/practice'
import type { Taught } from '../../src/core/recording'
import type { RouteSpec } from '../../src/core/route'

const road = (seed: number, obstacles: RouteSpec['obstacles'] = 'some'): RouteSpec =>
  ({ type: 'coast', seed, weather: 'clear', obstacles })

describe('reward', () => {
  const at = (offset: number) => ({ place: { offset }, route: { half: 4 } }) as Drive

  it('follows the table', () => {
    expect(progressReward(at(-2), 0.4, 0.1, 0.1, false)).toBeCloseTo(0.039, 6)
    expect(progressReward(at(-2), 0.4, 0.3, 0.1, false)).toBeCloseTo(0.037, 6)
    expect(progressReward(at(5), 0.4, 0.1, 0.1, false)).toBeCloseTo(0.019, 6)
    expect(progressReward(at(-2), 0, 0, 0, true)).toBeCloseTo(-1.001, 6)
  })

  it('pull fades to 20% and stays', () => {
    expect([0, 5, 8, 10, 50].map(n => +pullAfter(n, 1).toFixed(6))).toEqual([1, 0.5, 0.2, 0.2, 0.2])
    expect(pullAfter(0, 0)).toBe(0)
  })
})

it('every attempt starts with a clear road ahead', () => {
  const template = createDrive(road(3, 'lots'), CROSSOVER, false), r = rng(1)
  for (let k = 0; k < 500; k++) {
    const d = startSomewhere(template, r)
    expect(d.status).toBe('driving')
    expect(d.place.s).toBeGreaterThan(19)
    expect(d.place.s).toBeLessThan(4521)
    expect(Math.abs(d.place.offset + 2)).toBeLessThan(1.6)
    expect(d.obstacles.items.some(o => o.s > d.place.s - 4.9 && o.s < d.place.s + 19.9)).toBe(false)
  }
})

it('half the cars are on the player\'s road', () => {
  const seeds = createPractice(createNets(rng(1)), road(77), CROSSOVER, [], rng(2), false).cars().map(d => d.route.spec.seed)
  expect(seeds.slice(0, 4)).toEqual([77, 77, 77, 77])
  expect(new Set(seeds).size).toBe(5)
})

it('an update needs 256 decisions, 1280 steps', () => {
  const practice = createPractice(createNets(rng(1)), road(77), CROSSOVER, [], rng(2), false)
  const calls = () => { let n = 1; while (!practice.step()) n++; return n }
  expect(calls()).toBe(1280)
  let batches = 1
  while (!practice.learn(0)) batches++
  expect(batches).toBe(48)
  expect(calls()).toBe(1280)
})

describe('held actions', () => {
  const practice = () => createPractice(createNets(rng(1)), road(77), CROSSOVER, [], rng(2), false)

  it('an action is held for 5 steps, and one step moves a car by one DT', () => {
    const p = practice(), d = p.cars()[0], steers: number[] = []
    for (let k = 0; k < 20; k++) {
      const { time } = d
      p.step()
      expect(d.time - time).toBeCloseTo(DT, 9)
      steers.push(d.applied.steer)
    }
    expect(HOLD).toBe(5)
    for (let k = 1; k < 20; k++) expect(steers[k] !== steers[k - 1]).toBe(k % 5 === 0)
  })

  it('a car that crashed is replaced at once, and the new one waits for the next decision', () => {
    const p = practice()
    p.step()
    const crashed = p.cars()[0]
    crashed.car.tip = 1
    crashed.car.roll = 2
    crashed.spec = { ...crashed.spec, tipLimit: -1 }
    p.step()
    const next = p.cars()[0]
    expect(next).not.toBe(crashed)
    expect(p.runs()).toBe(1)
    for (let k = 2; k < 5; k++) p.step()
    expect(next.steps).toBe(0)
    p.step()
    expect(next.steps).toBe(1)
  })
})

it('a car that makes no progress ends its attempt after 5 seconds', () => {
  const practice = createPractice(createNets(rng(1)), road(77), CROSSOVER, [], rng(2), false)
  const held = practice.cars()[0], { x, z } = held.car
  let steps = 0
  while (practice.cars()[0] === held && steps < 300) {
    practice.step()
    Object.assign(held.car, { x, z, u: 0, v: 0, r: 0 })
    steps++
  }
  expect(steps).toBeGreaterThanOrEqual(250)
  expect(steps).toBeLessThan(255)
  expect(practice.runs()).toBeGreaterThanOrEqual(1)
})

describe('learning', () => {
  const drive = (recordDrive({ type: 'coast', seed: 1010, weather: 'clear', obstacles: 'some' }, CROSSOVER, createKeyboardPlayer(5, 0.04)).taught as Taught).recording
  const update = (p: ReturnType<typeof createPractice>, pull: number) => {
    while (!p.step());
    while (!p.learn(pull));
  }

  it('only the value network changes in the first two updates after copying', () => {
    const nets = createNets(rng(1)), before = weightsOf(nets)
    const practice = createPractice(nets, road(1010), CROSSOVER, [drive], rng(2), true)
    update(practice, 1)
    update(practice, 1)
    const after = weightsOf(nets)
    expect(after.policy).toEqual(before.policy)
    expect(after.logStd).toEqual(before.logStd)
    expect(after.value).not.toEqual(before.value)
    update(practice, 1)
    expect(weightsOf(nets).policy).not.toEqual(before.policy)
  }, 30000)

  it('same seed gives the same weights', () => {
    const run = () => {
      const nets = createNets(rng(1)), practice = createPractice(nets, road(1010), CROSSOVER, [drive], rng(2), false)
      update(practice, 1)
      update(practice, 1)
      return weightsOf(nets)
    }
    const first = run()
    expect(isUsable(first)).toBe(true)
    expect(run()).toEqual(first)
  }, 30000)
})

it('uses the chosen car on the chosen kind of road, away from its end', () => {
  const own: RouteSpec = { type: 'forest', seed: 5, weather: 'rain', obstacles: 'lots' }
  const p = createPractice(createNets(rng(1)), own, carById('jeep'), [], rng(2), false)
  for (const d of p.cars()) {
    expect(d.spec.id).toBe('jeep')
    expect(d.route.spec).toMatchObject({ type: 'forest', weather: 'rain', obstacles: 'lots' })
  }
  const template = p.cars()[0], r = rng(3)
  for (let k = 0; k < 300; k++) expect(startSomewhere(template, r).place.s).toBeLessThan(3001)
})
