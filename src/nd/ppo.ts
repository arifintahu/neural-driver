// PPO: diagonal-Gaussian policy maths, rollout storage, GAE, and the clipped objective.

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
