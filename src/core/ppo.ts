// PPO: diagonal-Gaussian policy maths, rollout storage, GAE, and the clipped objective.

import { Net } from './net'

export const ACT_DIM = 2

export const LOG_STD_INIT = Math.log(0.6)
export const LOG_STD_MIN = Math.log(0.05)
export const LOG_STD_MAX = Math.log(1.0)

const HALF_LOG_2PI = 0.5 * Math.log(2 * Math.PI)
const HALF_LOG_2PIE = 0.5 * Math.log(2 * Math.PI * Math.E)

/** Log density of the pre-clamp sample `u` under a diagonal Gaussian. */
export function logProbOf(u: Float32Array, mean: Float32Array, logStd: Float32Array): number {
  let lp = 0
  for (let i = 0; i < mean.length; i++) {
    const z = (u[i] - mean[i]) / Math.exp(logStd[i])
    lp += -0.5 * z * z - logStd[i] - HALF_LOG_2PI
  }
  return lp
}

/** Differential entropy of a diagonal Gaussian; depends only on sigma. */
export function entropyOf(logStd: Float32Array): number {
  let e = 0
  for (let i = 0; i < logStd.length; i++) e += logStd[i] + HALF_LOG_2PIE
  return e
}

/** Writes an unclamped sample into `out`. Callers clamp to the action range for execution
 *  but keep this raw value for the log-probability. */
export function sampleAction(mean: Float32Array, logStd: Float32Array, out: Float32Array, randn: () => number): void {
  for (let i = 0; i < mean.length; i++) out[i] = mean[i] + Math.exp(logStd[i]) * randn()
}

export function clampLogStd(logStd: Float32Array): void {
  for (let i = 0; i < logStd.length; i++) {
    logStd[i] = Math.max(LOG_STD_MIN, Math.min(LOG_STD_MAX, logStd[i]))
  }
}

export type Lane = {
  obs: Float32Array[]
  act: Float32Array[]
  logp: Float32Array
  val: Float32Array
  rew: Float32Array
  terminated: Uint8Array
  truncated: Uint8Array
  bootVal: Float32Array
  n: number
}

/** One independent transition sequence per car. Keeping lanes separate rather than
 *  interleaving is what makes the GAE boundary handling tractable. */
export class RolloutBuffer {
  readonly lanes: Lane[] = []

  constructor(laneCount: number, readonly steps: number) {
    for (let i = 0; i < laneCount; i++) {
      this.lanes.push({
        obs: [], act: [],
        logp: new Float32Array(steps),
        val: new Float32Array(steps),
        rew: new Float32Array(steps),
        terminated: new Uint8Array(steps),
        truncated: new Uint8Array(steps),
        bootVal: new Float32Array(steps),
        n: 0
      })
    }
  }

  push(lane: number, obs: Float32Array, act: Float32Array, logp: number, val: number,
       rew: number, terminated: boolean, truncated: boolean, bootVal: number) {
    const L = this.lanes[lane]
    if (L.n >= this.steps) {
      throw new Error(`RolloutBuffer: lane ${lane} is already full (capacity ${this.steps})`)
    }
    const i = L.n
    L.obs[i] = Float32Array.from(obs)
    L.act[i] = Float32Array.from(act)
    L.logp[i] = logp
    L.val[i] = val
    L.rew[i] = rew
    L.terminated[i] = terminated ? 1 : 0
    L.truncated[i] = truncated ? 1 : 0
    L.bootVal[i] = bootVal
    L.n = i + 1
  }

  get full() { return this.lanes.every(l => l.n >= this.steps) }

  reset() {
    // logp/val/rew are left uncleared here: every reader (computeGAE, the minibatch builder)
    // bounds its loop by `n`, and `push` always overwrites index i before it can be read, so
    // stale contents past the old `n` are never observed. terminated/truncated/bootVal are
    // still zeroed below, matching the array-level reset that obs/act get via length = 0 —
    // not required for correctness, just kept symmetric with the rest of this reset.
    for (const l of this.lanes) {
      l.n = 0
      l.obs.length = 0
      l.act.length = 0
      l.terminated.fill(0)
      l.truncated.fill(0)
      l.bootVal.fill(0)
    }
  }
}

/**
 * Generalised advantage estimation over one lane.
 *
 * Three distinct boundary cases, all of which cut the advantage chain but differ in what
 * they bootstrap from:
 *   terminated -> V(s') is genuinely 0
 *   truncated  -> V(s') is the stored bootVal for the pre-reset state
 *   lane end   -> V(s') is lastVal for the state the next rollout resumes from
 */
export function computeGAE(lane: Lane, lastVal: number, gamma: number, lam: number) {
  const T = lane.n
  const adv = new Float32Array(T)
  const ret = new Float32Array(T)
  let carry = 0
  for (let t = T - 1; t >= 0; t--) {
    let nextV: number
    let chain: number
    if (lane.terminated[t]) { nextV = 0; chain = 0 }
    else if (lane.truncated[t]) { nextV = lane.bootVal[t]; chain = 0 }
    else if (t === T - 1) { nextV = lastVal; chain = 0 }
    else { nextV = lane.val[t + 1]; chain = 1 }
    const delta = lane.rew[t] + gamma * nextV - lane.val[t]
    carry = delta + gamma * lam * chain * carry
    adv[t] = carry
    ret[t] = carry + lane.val[t]
  }
  return { adv, ret }
}

export type Batch = {
  obs: Float32Array[]
  act: Float32Array[]
  logpOld: Float32Array
  adv: Float32Array
  ret: Float32Array
}

export type PPOHyper = { clip: number; valueCoef: number; entCoef: number }

export type PPOStats = {
  loss: number
  policyLoss: number
  valueLoss: number
  entropy: number
  approxKL: number
  clipFrac: number
}

/** Squashed policy mean for one observation. */
export function policyMean(policy: Net, obs: Float32Array, out: Float32Array) {
  const raw = policy.forward(obs)
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(raw[i])
}

/**
 * Accumulates gradients of the PPO objective into `policy`, `value` and `logStdGrad`.
 * Existing gradients are zeroed first, so one call equals one minibatch.
 */
export function ppoGrads(
  policy: Net, value: Net, logStd: Float32Array, logStdGrad: Float32Array,
  batch: Batch, hp: PPOHyper
): PPOStats {
  const n = batch.obs.length
  policy.zeroGrad()
  value.zeroGrad()
  logStdGrad.fill(0)

  const dim = logStd.length
  const mean = new Float32Array(dim)
  const dRaw = new Float32Array(dim)
  const dvOut = new Float32Array(1)

  let policyLoss = 0, valueLoss = 0, klSum = 0, clipped = 0

  for (let k = 0; k < n; k++) {
    const obs = batch.obs[k], u = batch.act[k], A = batch.adv[k]

    // --- policy forward ---
    const raw = policy.forward(obs)
    for (let i = 0; i < dim; i++) mean[i] = Math.tanh(raw[i])
    const logp = logProbOf(u, mean, logStd)
    const logRatio = logp - batch.logpOld[k]
    const ratio = Math.exp(logRatio)

    const lo = 1 - hp.clip, hi = 1 + hp.clip
    const unclipped = ratio * A
    const clampedRatio = Math.max(lo, Math.min(hi, ratio))
    const clippedTerm = clampedRatio * A
    const objective = Math.min(unclipped, clippedTerm)
    policyLoss += -objective / n

    // d(-min)/d ratio: -A unless the clipped branch is binding, in which case zero.
    const clipBinding = ratio < lo || ratio > hi
    const usesUnclipped = unclipped <= clippedTerm
    const dRatio = (usesUnclipped || !clipBinding) ? -A / n : 0
    const dLogp = dRatio * ratio

    for (let i = 0; i < dim; i++) {
      const sigma = Math.exp(logStd[i])
      const z = (u[i] - mean[i]) / sigma
      // logp gradients
      dRaw[i] = dLogp * (z / sigma) * (1 - mean[i] * mean[i])
      logStdGrad[i] += dLogp * (z * z - 1)
    }
    policy.backward(dRaw)

    // --- value forward ---
    const v = value.forward(obs)[0]
    const diff = v - batch.ret[k]
    valueLoss += hp.valueCoef * diff * diff / n
    dvOut[0] = 2 * hp.valueCoef * diff / n
    value.backward(dvOut)

    // PPO health indicators
    klSum += (ratio - 1) - logRatio
    if (clipBinding) clipped++
  }

  // Entropy does not depend on the sample, so it enters the loss once.
  const ent = entropyOf(logStd)
  for (let i = 0; i < dim; i++) logStdGrad[i] += -hp.entCoef

  return {
    loss: policyLoss + valueLoss - hp.entCoef * ent,
    policyLoss,
    valueLoss,
    entropy: ent,
    approxKL: klSum / n,
    clipFrac: clipped / n
  }
}
