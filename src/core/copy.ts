// Learning from the player: makes the network do what the player did in the same situation.

import { Adam, type Net } from './net'
import type { Nets } from './pilot'
import { ACT_DIM } from './ppo'
import type { Recording } from './recording'
import { INPUTS, maskInputs, type Sensors } from './sensors'

/** Several drives as one long list of samples, without copying them. */
export type Samples = {
  count: number
  /** Only valid until the next call. */
  inputsAt(i: number): Float32Array
  steer(i: number): number
  pedal(i: number): number
}

/** Steering values are small, so without this only the pedals would be learned. */
const STEER_WEIGHT = 20
const BATCH = 128, BATCHES_PER_CHECK = 100, PATIENCE = 8, SMALLEST_GAIN = 1e-5
const LEARNING_RATE = 1e-3
const SPREAD_AFTER_COPYING = 0.2
/** Neighbouring samples are nearly the same, so whole blocks are held back. */
const BLOCK = 250, HELD_BACK_EVERY = 10

/** Drives are recorded with every sensor on. Here the ones that are off are hidden. */
export function joinRecordings(list: Recording[], sensors: Sensors): Samples {
  const starts: number[] = [], seen = new Float32Array(INPUTS)
  let count = 0
  for (const r of list) { starts.push(count); count += r.count }
  const find = (i: number): [Recording, number] => {
    let n = starts.length - 1
    while (starts[n] > i) n--
    return [list[n], i - starts[n]]
  }
  const action = (i: number, which: number) => {
    const [r, k] = find(i)
    return r.actions[k * ACT_DIM + which]
  }
  return {
    count,
    inputsAt(i) {
      const [r, k] = find(i)
      seen.set(r.inputs.subarray(k * INPUTS, (k + 1) * INPUTS))
      return maskInputs(seen, sensors)
    },
    steer: i => action(i, 0),
    pedal: i => action(i, 1)
  }
}

/** Adds the gradient of `strength` times the error on `samples`, and returns the error. */
export function addCopyGradient(policy: Net, set: Samples, samples: number[], strength: number): number {
  const back = new Float32Array(ACT_DIM), n = samples.length
  let error = 0
  for (const k of samples) {
    const raw = policy.forward(set.inputsAt(k))
    const steer = Math.tanh(raw[0]), pedal = Math.tanh(raw[1])
    const steerError = steer - set.steer(k), pedalError = pedal - set.pedal(k)
    error += (STEER_WEIGHT * steerError ** 2 + pedalError ** 2) / n
    if (strength === 0) continue
    back[0] = strength * 2 * STEER_WEIGHT * steerError * (1 - steer * steer) / n
    back[1] = strength * 2 * pedalError * (1 - pedal * pedal) / n
    policy.backward(back)
  }
  return error
}

/** Learns until the samples it does not see stop getting better, or until the time is up. */
export function copyDrives(
  nets: Nets, list: Recording[], sensors: Sensors, rng: () => number, timeIsUp: () => boolean
): { error: number; batches: number } {
  const { policy, logStd } = nets, set = joinRecordings(list, sensors), adam = new Adam(policy.paramList(), LEARNING_RATE)
  const train: number[] = [], heldBack: number[] = []
  for (let k = 0; k < set.count; k++) {
    (Math.floor(k / BLOCK) % HELD_BACK_EVERY === HELD_BACK_EVERY - 1 ? heldBack : train).push(k)
  }

  const copyOfWeights = () => policy.paramList().map(p => Float32Array.from(p))
  let error = Infinity, best = copyOfWeights(), batches = 0, withoutGain = 0
  do {
    for (let b = 0; b < BATCHES_PER_CHECK; b++) {
      policy.zeroGrad()
      addCopyGradient(policy, set, Array.from({ length: BATCH }, () => train[Math.floor(rng() * train.length)]), 1)
      adam.step(policy.gradList())
    }
    batches += BATCHES_PER_CHECK
    const now = addCopyGradient(policy, set, heldBack, 0)
    if (now < error - SMALLEST_GAIN) {
      error = now
      best = copyOfWeights()
      withoutGain = 0
    } else withoutGain++
  } while (withoutGain < PATIENCE && !timeIsUp())

  policy.paramList().forEach((p, i) => p.set(best[i]))
  logStd.fill(Math.log(SPREAD_AFTER_COPYING))
  return { error, batches }
}
