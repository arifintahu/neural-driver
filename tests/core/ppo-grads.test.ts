import { describe, expect, it } from 'vitest'
import { Net } from '../../src/core/net'
import { rng as seeded } from '../../src/core/math'
import { Batch, PPOHyper, policyMean, ppoGrads } from '../../src/core/ppo'
import { logProbOf } from '../../src/core/ppo'

const OBS = 5
const HP: PPOHyper = { clip: 0.2, valueCoef: 0.5, entCoef: 0.01 }

function makeBatch(rng: () => number, policy: Net, logStd: Float32Array, shiftLogpOld: number, mixedSigns: boolean): Batch {
  const n = 6
  const obs: Float32Array[] = []
  const act: Float32Array[] = []
  const logpOld = new Float32Array(n)
  const adv = new Float32Array(n)
  const ret = new Float32Array(n)
  const mean = new Float32Array(2)
  for (let k = 0; k < n; k++) {
    const o = new Float32Array(OBS)
    for (let i = 0; i < OBS; i++) o[i] = rng() * 2 - 1
    obs.push(o)
    policyMean(policy, o, mean)
    const u = Float32Array.from([mean[0] + (rng() * 2 - 1) * 0.3, mean[1] + (rng() * 2 - 1) * 0.3])
    act.push(u)
    logpOld[k] = logProbOf(u, mean, logStd) + shiftLogpOld
    adv[k] = mixedSigns ? (k % 2 === 0 ? 1 : -1) * (0.5 + rng()) : 0.5 + rng()
    ret[k] = rng() * 2 - 1
  }
  return { obs, act, logpOld, adv, ret }
}

/** Central finite differences over every parameter, compared to the analytic gradient. */
function checkGradients(shiftLogpOld: number, mixedSigns: boolean, seed: number) {
  const rng = seeded(seed)
  const policy = new Net(OBS, [{ units: 7, act: 'tanh' }, { units: 2, act: 'linear' }], 'he', seeded(1))
  const value = new Net(OBS, [{ units: 7, act: 'tanh' }, { units: 1, act: 'linear' }], 'he', seeded(2))
  const logStd = Float32Array.from([Math.log(0.5), Math.log(0.35)])
  const logStdGrad = new Float32Array(2)
  const batch = makeBatch(rng, policy, logStd, shiftLogpOld, mixedSigns)

  ppoGrads(policy, value, logStd, logStdGrad, batch, HP)
  const analytic = [
    ...policy.gradList().map(g => Float32Array.from(g)),
    ...value.gradList().map(g => Float32Array.from(g)),
    Float32Array.from(logStdGrad)
  ]
  const params = [...policy.paramList(), ...value.paramList(), logStd]

  const scratch = new Float32Array(2)
  const EPS = 1e-3
  let worst = 0
  for (let p = 0; p < params.length; p++) {
    for (let i = 0; i < params[p].length; i++) {
      const orig = params[p][i]
      params[p][i] = orig + EPS
      const hi = ppoGrads(policy, value, logStd, scratch, batch, HP).loss
      params[p][i] = orig - EPS
      const lo = ppoGrads(policy, value, logStd, scratch, batch, HP).loss
      params[p][i] = orig
      const numeric = (hi - lo) / (2 * EPS)
      worst = Math.max(worst, Math.abs(numeric - analytic[p][i]) / Math.max(1e-3, Math.abs(numeric)))
    }
  }
  return worst
}

// Tolerance rationale — measured, not guessed.
//
// Net stores every activation, weight and gradient in Float32Array, so both the analytic
// gradient and the central-difference numeric gradient are computed through Float32
// rounding. A double-precision reimplementation of the identical maths reaches ~1e-4;
// the Float32 version tops out around 2.3e-2. So the brief's original 2e-3 was below the
// arithmetic's own noise floor and flaked.
//
// The threshold was then mutation-tested: correct code peaks at 2.07e-2 (a ~2.4x margin),
// while every bug class constructed against it is caught 12/12 —
//   inverted clip condition      1.0  - 283   (all three regimes)
//   dropped tanh derivative      31   - 159   (all three regimes)
//   flipped logStd sign          1.99 - 3.03  (all three regimes)
//   entropy applied per-sample   8.4e-2 - 11.9 (regimes 1 and 2 only)
//   clip gradient never zeroed   282          (CLIP-BINDING REGIME ONLY)
//
// That last row is why all three regimes below must stay. Forgetting to zero the gradient
// when the clip binds is invisible at ratios near one — it is a bug that behaves correctly
// right up until the update is largest. Deleting the third test would hide it entirely.
const GRAD_TOL = 5e-2

describe('ppoGrads', () => {
  it('matches finite differences with ratios near one', () => {
    expect(checkGradients(0, false, 21)).toBeLessThan(GRAD_TOL)
  })

  it('matches finite differences with mixed-sign advantages', () => {
    expect(checkGradients(0, true, 22)).toBeLessThan(GRAD_TOL)
  })

  it('matches finite differences when the clip is binding', () => {
    // A large logpOld shift drives ratios far outside [0.8, 1.2].
    expect(checkGradients(-1.5, true, 23)).toBeLessThan(GRAD_TOL)
  })

  it('reports a clip fraction of zero when ratios are all one', () => {
    const rng = seeded(31)
    const policy = new Net(OBS, [{ units: 6, act: 'tanh' }, { units: 2, act: 'linear' }], 'he', seeded(1))
    const value = new Net(OBS, [{ units: 6, act: 'tanh' }, { units: 1, act: 'linear' }], 'he', seeded(2))
    const logStd = Float32Array.from([Math.log(0.5), Math.log(0.5)])
    const batch = makeBatch(rng, policy, logStd, 0, true)
    const st = ppoGrads(policy, value, logStd, new Float32Array(2), batch, HP)
    expect(st.clipFrac).toBe(0)
    expect(st.approxKL).toBeCloseTo(0, 6)
  })

  it('drives the policy toward actions with positive advantage', () => {
    // One sample, positive advantage: a gradient step must raise its log-probability.
    const rng = seeded(41)
    const policy = new Net(OBS, [{ units: 6, act: 'tanh' }, { units: 2, act: 'linear' }], 'he', seeded(1))
    const value = new Net(OBS, [{ units: 6, act: 'tanh' }, { units: 1, act: 'linear' }], 'he', seeded(2))
    const logStd = Float32Array.from([Math.log(0.5), Math.log(0.5)])
    const mean = new Float32Array(2)
    const o = new Float32Array(OBS)
    for (let i = 0; i < OBS; i++) o[i] = rng() * 2 - 1
    policyMean(policy, o, mean)
    const u = Float32Array.from([mean[0] + 0.25, mean[1] - 0.2])
    const batch: Batch = {
      obs: [o], act: [u],
      logpOld: Float32Array.from([logProbOf(u, mean, logStd)]),
      adv: Float32Array.from([1]),
      ret: Float32Array.from([0])
    }
    const before = logProbOf(u, mean, logStd)
    const lsGrad = new Float32Array(2)
    ppoGrads(policy, value, logStd, lsGrad, batch, HP)
    const params = policy.paramList(), grads = policy.gradList()
    for (let p = 0; p < params.length; p++) {
      for (let i = 0; i < params[p].length; i++) params[p][i] -= 0.05 * grads[p][i]
    }
    policyMean(policy, o, mean)
    expect(logProbOf(u, mean, logStd)).toBeGreaterThan(before)
  })

  it('reports a positive value loss when predictions miss the return', () => {
    const rng = seeded(51)
    const policy = new Net(OBS, [{ units: 6, act: 'tanh' }, { units: 2, act: 'linear' }], 'he', seeded(1))
    const value = new Net(OBS, [{ units: 6, act: 'tanh' }, { units: 1, act: 'linear' }], 'he', seeded(2))
    const logStd = Float32Array.from([Math.log(0.5), Math.log(0.5)])
    const batch = makeBatch(rng, policy, logStd, 0, false)
    batch.ret.fill(10)
    const st = ppoGrads(policy, value, logStd, new Float32Array(2), batch, HP)
    expect(st.valueLoss).toBeGreaterThan(1)
  })
})
