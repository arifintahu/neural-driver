import { expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { createDrive, stepDrive } from '../../src/core/drive'
import { rng } from '../../src/core/math'
import { createLayers, createNets, createPilot, isUsable, loadWeights, toAction, toInput, weightsOf } from '../../src/core/pilot'
import { DEFAULT_SENSORS, maskInputs, readInputs } from '../../src/core/sensors'

const make = (help = false) =>
  createDrive({ type: 'coast', seed: 1, weather: 'clear', obstacles: 'none' }, CROSSOVER, help)

it('an action survives the round trip', () => {
  for (const i of [
    { steer: -0.3, throttle: 0.6, brake: 0, handbrake: 0 },
    { steer: 0.2, throttle: 0, brake: 0.4, handbrake: 0 }
  ]) expect(toInput(...toAction(i), 10)).toEqual(i)
})

it('limits what the network asks for', () => {
  expect(toInput(3, 5, 10)).toEqual({ steer: 1, throttle: 1, brake: 0, handbrake: 0 })
})

it('creeps instead of standing still', () => {
  expect(toInput(0, -1, 0)).toEqual({ steer: 0, throttle: 0.3, brake: 0, handbrake: 0 })
  expect(toInput(0, -1, 10)).toEqual({ steer: 0, throttle: 0, brake: 1, handbrake: 0 })
  expect(toInput(0, 0.8, 0).throttle).toBe(0.8)
})

it('rejects broken weights', () => {
  const good = weightsOf(createNets(rng(1)))
  expect(isUsable(good)).toBe(true)
  const nan = structuredClone(good)
  nan.policy[2][5] = NaN
  expect(isUsable(nan)).toBe(false)
  const short = structuredClone(good)
  short.value[0] = short.value[0].slice(1)
  expect(isUsable(short)).toBe(false)
  expect(isUsable({ ...good, logStd: undefined } as never)).toBe(false)
  expect(isUsable(null)).toBe(false)
})

it('weights are copies that drive the same way after loading', () => {
  const nets = createNets(rng(1)), saved = weightsOf(nets), d = make()
  const before = createPilot(saved, DEFAULT_SENSORS)(d)
  nets.policy.layers[0].weights.fill(9)
  expect(createPilot(saved, DEFAULT_SENSORS)(d)).toEqual(before)
  const other = createNets(rng(2))
  loadWeights(other, saved)
  expect(createPilot(weightsOf(other), DEFAULT_SENSORS)(d)).toEqual(before)
  expect(createPilot(weightsOf(createNets(rng(2))), DEFAULT_SENSORS)(d)).not.toEqual(before)
})

it('drive.applied is what the car got, help included', () => {
  const d = make(true)
  d.car.u = 25
  for (let k = 0; k < 50; k++) stepDrive(d, { left: false, right: true, up: true, down: false, handbrake: false })
  expect(d.applied.steer).toBeGreaterThan(0)
  expect(d.applied.steer).toBeLessThan(d.input.steer)
})

it('does not react to a sensor that is off', () => {
  const w = weightsOf(createNets(rng(1))), d = make()
  const all = createPilot(w, DEFAULT_SENSORS), blind = createPilot(w, { lidar: false, camera: false, radar: false, close: false })
  const before = [all(d), blind(d)]
  d.car.h += 0.3
  expect(all(d)).not.toEqual(before[0])
  expect(blind(d)).toEqual(before[1])
})

it('shows what every layer gives, and the last one is what the pilot does', () => {
  const w = weightsOf(createNets(rng(3))), before = structuredClone(w), layers = createLayers(w), pilot = createPilot(w, DEFAULT_SENSORS), d = make()
  for (let k = 0; k < 100; k++) {
    const [first, second, last] = layers(maskInputs(readInputs(d), DEFAULT_SENSORS)), input = pilot(d)
    expect([first.length, second.length, last.length]).toEqual([24, 16, 2])
    expect(toInput(last[0], last[1], d.car.u)).toEqual(input)
    stepDrive(d, input)
  }
  expect(w).toEqual(before)
})
