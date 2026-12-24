// Driving with a network: its size, its weights, and what its two outputs mean.

import type { Drive } from './drive'
import { clamp } from './math'
import { Net, type LayerSpec } from './net'
import { ACT_DIM, policyMean } from './ppo'
import { INPUTS, maskInputs, readInputs, type Sensors } from './sensors'
import type { Input } from './vehicle'

/** Copies of `Net.paramList()`, so they can be saved and sent to a worker. */
export type Weights = { policy: Float32Array[]; value: Float32Array[]; logStd: Float32Array }
export type Nets = { policy: Net; value: Net; logStd: Float32Array }

const HIDDEN: LayerSpec[] = [{ units: 24, act: 'tanh' }, { units: 16, act: 'tanh' }]
const FIRST_SPREAD = 0.5
const CREEP_BELOW = 2, CREEP = 0.3

export function createNets(rng: () => number): Nets {
  const policy = new Net(INPUTS, [...HIDDEN, { units: ACT_DIM, act: 'linear' }], 'xavier', rng)
  const value = new Net(INPUTS, [...HIDDEN, { units: 1, act: 'linear' }], 'xavier', rng)
  // A new driver starts close to "do nothing" instead of with a random habit.
  const last = policy.layers[policy.layers.length - 1].weights
  for (let i = 0; i < last.length; i++) last[i] *= 0.1
  return { policy, value, logStd: new Float32Array(ACT_DIM).fill(Math.log(FIRST_SPREAD)) }
}

const copy = (list: Float32Array[]) => list.map(a => Float32Array.from(a))

export const weightsOf = (n: Nets): Weights =>
  ({ policy: copy(n.policy.paramList()), value: copy(n.value.paramList()), logStd: Float32Array.from(n.logStd) })

export function loadWeights(n: Nets, w: Weights): void {
  n.policy.paramList().forEach((p, i) => p.set(w.policy[i]))
  n.value.paramList().forEach((p, i) => p.set(w.value[i]))
  n.logStd.set(w.logStd)
}

const sizes = (outputs: number) => {
  const units = [INPUTS, ...HIDDEN.map(l => l.units), outputs]
  return units.slice(1).flatMap((n, i) => [units[i] * n, n])
}

/** True when the weights fit the network and every number is finite. */
export function isUsable(w: unknown): w is Weights {
  const { policy, value, logStd } = (w ?? {}) as Partial<Weights>
  const fits = (list: unknown, wanted: number[]) =>
    Array.isArray(list) && list.length === wanted.length && list.every((a, i) =>
      a instanceof Float32Array && a.length === wanted[i] && a.every(Number.isFinite))
  return fits(policy, sizes(ACT_DIM)) && fits(value, sizes(1)) && fits([logStd], [ACT_DIM])
}

/** The AI cannot reverse, and like an automatic car it creeps instead of holding itself still. */
export function toInput(steer: number, pedal: number, u: number): Input {
  const p = clamp(u < CREEP_BELOW ? Math.max(pedal, CREEP) : pedal, -1, 1)
  return { steer: clamp(steer, -1, 1), throttle: p > 0 ? p : 0, brake: p < 0 ? -p : 0, handbrake: 0 }
}

export const toAction = (i: Input): [steer: number, pedal: number] =>
  [i.steer, i.brake > 0.02 ? -i.brake : i.throttle]

export function createPilot(w: Weights, sensors: Sensors): (d: Drive) => Input {
  const nets = createNets(() => 0.5), mean = new Float32Array(ACT_DIM)
  loadWeights(nets, w)
  return d => {
    policyMean(nets.policy, maskInputs(readInputs(d), sensors), mean)
    return toInput(mean[0], mean[1], d.car.u)
  }
}

/** What each layer of the network gives, for looking inside it. The last one is what the pilot does. */
export function createLayers(w: Weights): (inputs: Float32Array) => Float32Array[] {
  const nets = createNets(() => 0.5), mean = new Float32Array(ACT_DIM)
  loadWeights(nets, w)
  return inputs => {
    policyMean(nets.policy, inputs, mean)
    const [first, second] = nets.policy.layers
    return [first.y, second.y, mean].map(l => Float32Array.from(l))
  }
}
