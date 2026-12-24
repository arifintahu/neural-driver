import { expect, it } from 'vitest'
import { addCopyGradient, copyDrives, joinRecordings } from '../../src/core/copy'
import { rng } from '../../src/core/math'
import { createNets, isUsable, weightsOf } from '../../src/core/pilot'
import type { Recording } from '../../src/core/recording'
import type { Sensors } from '../../src/core/sensors'

const ALL: Sensors = { lidar: true, camera: true, radar: true, close: true }

/** A made-up drive where the right steering is half of input 16. */
function simpleRule(count: number, seed: number): Recording {
  const r = rng(seed), inputs = new Float32Array(count * 35), actions = new Float32Array(count * 2)
  for (let k = 0; k < count; k++) {
    for (let i = 0; i < 35; i++) inputs[k * 35 + i] = i === 16 ? r() * 2 - 1 : 0
    actions[k * 2] = 0.5 * inputs[k * 35 + 16]
    actions[k * 2 + 1] = 0.3
  }
  return { version: 1, route: { type: 'coast', seed, weather: 'clear', obstacles: 'none' }, car: 'crossover', count, inputs, actions }
}

const heldBack = (count: number) => Array.from({ length: count }, (_, k) => k).filter(k => Math.floor(k / 250) % 10 === 9)

it('joins drives without mixing them up', () => {
  const a = simpleRule(3, 1), b = simpleRule(4, 2), set = joinRecordings([a, b], ALL)
  expect(set.count).toBe(7)
  expect(set.inputsAt(3)).toEqual(b.inputs.subarray(0, 35))
  expect(set.steer(2)).toBe(a.actions[4])
  expect(set.steer(6)).toBe(b.actions[6])
  expect(set.pedal(6)).toBe(b.actions[7])
})

it('gradient matches finite differences', () => {
  const { policy } = createNets(rng(1)), set = joinRecordings([simpleRule(3, 1)], ALL), samples = [0, 1, 2]
  policy.zeroGrad()
  addCopyGradient(policy, set, samples, 0.7)
  const wanted = policy.gradList().map(g => Float32Array.from(g))
  const step = 1e-2
  let checked = 0
  policy.paramList().forEach((p, l) => {
    for (let i = 0; i < p.length; i += 7) {
      const was = p[i]
      p[i] = was + step
      const up = addCopyGradient(policy, set, samples, 0)
      p[i] = was - step
      const down = addCopyGradient(policy, set, samples, 0)
      p[i] = was
      expect(Math.abs(0.7 * (up - down) / (2 * step) - wanted[l][i])).toBeLessThan(1e-3)
      checked++
    }
  })
  expect(checked).toBeGreaterThan(100)
  expect(Math.max(...wanted.flatMap(g => Array.from(g, Math.abs)))).toBeGreaterThan(0.01)
})

it('learns a simple rule and becomes less random', () => {
  const nets = createNets(rng(1))
  const { error } = copyDrives(nets, [simpleRule(4000, 1)], ALL, rng(2), () => false)
  expect(error).toBeLessThan(0.01)
  expect(nets.logStd[0]).toBeCloseTo(Math.log(0.2), 5)
}, 60000)

it('keeps the best weights, not the last', () => {
  const nets = createNets(rng(1)), drive = simpleRule(4000, 1)
  const { error } = copyDrives(nets, [drive], ALL, rng(2), () => false)
  expect(addCopyGradient(nets.policy, joinRecordings([drive], ALL), heldBack(4000), 0)).toBeCloseTo(error, 6)
}, 60000)

it('stops when time is up', () => {
  const nets = createNets(rng(1))
  expect(copyDrives(nets, [simpleRule(4000, 1)], ALL, rng(2), () => true).batches).toBeLessThanOrEqual(100)
  expect(isUsable(weightsOf(nets))).toBe(true)
})

it('same seed gives the same weights', () => {
  const run = () => {
    const nets = createNets(rng(1))
    copyDrives(nets, [simpleRule(4000, 1)], ALL, rng(2), () => true)
    return weightsOf(nets)
  }
  expect(run()).toEqual(run())
})

it('leaves the network alone when the drive is damaged', () => {
  const nets = createNets(rng(1)), before = weightsOf(nets), drive = simpleRule(4000, 1)
  drive.actions.fill(NaN)
  copyDrives(nets, [drive], ALL, rng(2), () => true)
  expect(weightsOf(nets).policy).toEqual(before.policy)
})

it('hides what a sensor that is off has seen, and leaves the drive as it was', () => {
  const drive = simpleRule(4, 1), before = Float32Array.from(drive.inputs)
  const set = joinRecordings([drive], { ...ALL, camera: false })
  for (let k = 0; k < 4; k++) expect(set.inputsAt(k)[16]).toBe(0)
  expect(before[16]).not.toBe(0)
  expect(drive.inputs).toEqual(before)
  expect(joinRecordings([drive], ALL).inputsAt(0)[16]).toBe(before[16])
})
