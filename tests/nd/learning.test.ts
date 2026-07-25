import { describe, expect, it } from 'vitest'
import { Engine, EngineConfig } from '../../src/nd/engine'

/** Smaller than the shipping defaults so the test finishes in reasonable time. */
function trainingCfg(over: Partial<EngineConfig> = {}): EngineConfig {
  return {
    arch: [{ units: 16, act: 'tanh' }, { units: 16, act: 'tanh' }],
    init: 'he',
    beams: 12, fov: 3.4, range: 620,
    trackName: 'Oval', obstacleDensity: 0, obstacleSeed: 1,
    lr: 3e-4, gamma: 0.99, lam: 0.95, clip: 0.2,
    valueCoef: 0.5, entCoef: 0.01,
    rolloutSteps: 128, epochs: 4, minibatch: 256,
    showTrails: false, learning: true,
    ...over
  }
}

function train(e: Engine, updates: number) {
  while (e.update < updates) {
    e.tick(1)
    if (e.phase === 'update') e.finishUpdate()
  }
}

function meanOf(xs: number[]) { return xs.reduce((a, b) => a + b, 0) / xs.length }

describe('learning', () => {
  it('improves mean episode return on a clean track', { timeout: 600_000 }, () => {
    const e = new Engine(trainingCfg(), 1234)
    train(e, 200)

    const returns = e.snaps.map(s => s.meanReturn)
    const early = meanOf(returns.slice(20, 40))
    const late = meanOf(returns.slice(-20))

    // Trend, not monotonicity — PPO is noisy and local dips are expected.
    expect(late).toBeGreaterThan(early)
  })

  it('collapses exploration as it learns', { timeout: 600_000 }, () => {
    const e = new Engine(trainingCfg(), 4321)
    train(e, 120)
    const first = e.snaps[0].sigma[0]
    const last = e.snaps[e.snaps.length - 1].sigma[0]
    expect(last).toBeLessThan(first)
  })

  it('keeps approximate KL in a sane band', { timeout: 600_000 }, () => {
    const e = new Engine(trainingCfg(), 777)
    train(e, 60)
    for (const s of e.snaps) {
      expect(s.approxKL).toBeGreaterThanOrEqual(0)
      expect(s.approxKL).toBeLessThan(0.5)
    }
  })

  it('produces no NaN or Infinity anywhere in a snapshot', { timeout: 600_000 }, () => {
    const e = new Engine(trainingCfg(), 555)
    train(e, 40)
    for (const s of e.snaps) {
      for (const v of [s.meanReturn, s.policyLoss, s.valueLoss, s.entropy, s.approxKL, s.clipFrac, ...s.sigma, ...s.grads]) {
        expect(Number.isFinite(v)).toBe(true)
      }
    }
  })

  // Tuning note: at the default rolloutSteps: 128, meanEpisodeLength is a confounded
  // signal early in training — a near-random, barely-moving policy racks up long
  // "episodes" simply by not covering enough ground to reach a cone, which made the
  // early window look artificially good (~96-105 steps) and the test failed even
  // though meanReturn was improving throughout. Per the brief's lever order: raising
  // entCoef to 0.02 did not fix it (early 105.0 vs late 96.4, still failing); halving
  // lr to 1.5e-4 made it worse (early 98.4 vs late 73.7); reward scale has no exposed
  // EngineConfig knob (return normalisation is a hardcoded RunningStd in engine.ts) so
  // there was nothing to tune there. Raising rolloutSteps to 256 (lever 4) fixed it:
  // early 97.9 vs late 164.9, a clean pass, with meanReturn also continuing to climb
  // (~2 -> ~5-6) instead of plateauing. Two mechanisms could plausibly explain why
  // this lever worked, and this run does not distinguish between them: (1) a longer
  // rollout gives lower-variance advantage estimates, or (2) at a fixed update index
  // (e.snaps.slice(5, 20)), doubling rolloutSteps means each car has also seen ~2x
  // the environment steps and ~2x the gradient minibatches, which alone could shrink
  // the "hasn't started moving yet" window independent of any variance effect. All we
  // can claim is that raising rolloutSteps measurably fixed the test, not why.
  it('learns to avoid cones — fewer terminations with obstacles after training', { timeout: 900_000 }, () => {
    const e = new Engine(trainingCfg({ obstacleDensity: 0.06, rolloutSteps: 256 }), 2468)
    train(e, 60)
    const earlyLen = meanOf(e.snaps.slice(5, 20).map(s => s.meanEpisodeLength))
    const earlyReturn = meanOf(e.snaps.slice(5, 20).map(s => s.meanReturn))
    train(e, 250)
    const lateLen = meanOf(e.snaps.slice(-20).map(s => s.meanEpisodeLength))
    const lateReturn = meanOf(e.snaps.slice(-20).map(s => s.meanReturn))
    expect(lateLen).toBeGreaterThan(earlyLen)
    // Distinguishes "learned to dodge" from "learned to freeze": a policy that merely
    // stopped moving would also inflate meanEpisodeLength, but would not improve return.
    expect(lateReturn).toBeGreaterThan(earlyReturn)
  })
})
