import { describe, expect, it } from 'vitest'
import {
  clampLogStd, entropyOf, logProbOf, LOG_STD_MAX, LOG_STD_MIN, sampleAction
} from '../../src/core/ppo'

const HALF_LOG_2PI = 0.5 * Math.log(2 * Math.PI)

describe('logProbOf', () => {
  it('matches the closed form at the mean for a unit Gaussian', () => {
    const mean = Float32Array.from([0.2, -0.4])
    const logStd = Float32Array.from([0, 0])
    expect(logProbOf(mean, mean, logStd)).toBeCloseTo(-2 * HALF_LOG_2PI, 6)
  })

  it('drops by exactly 0.5 per standard deviation', () => {
    const mean = Float32Array.from([0])
    const logStd = Float32Array.from([0])
    const at = logProbOf(Float32Array.from([0]), mean, logStd)
    const one = logProbOf(Float32Array.from([1]), mean, logStd)
    expect(at - one).toBeCloseTo(0.5, 6)
  })

  it('accounts for sigma in the normalising term', () => {
    const mean = Float32Array.from([0])
    const logStd = Float32Array.from([Math.log(2)])
    expect(logProbOf(mean, mean, logStd)).toBeCloseTo(-Math.log(2) - HALF_LOG_2PI, 6)
  })

  it('is maximised at the mean', () => {
    const mean = Float32Array.from([0.3, -0.1])
    const logStd = Float32Array.from([Math.log(0.4), Math.log(0.7)])
    const best = logProbOf(mean, mean, logStd)
    for (const d of [-0.5, -0.2, 0.2, 0.5]) {
      expect(logProbOf(Float32Array.from([0.3 + d, -0.1]), mean, logStd)).toBeLessThan(best)
    }
  })
})

describe('entropyOf', () => {
  it('matches the closed form for a unit Gaussian', () => {
    expect(entropyOf(Float32Array.from([0]))).toBeCloseTo(0.5 * Math.log(2 * Math.PI * Math.E), 6)
  })

  it('sums across dimensions and grows with sigma', () => {
    const small = entropyOf(Float32Array.from([Math.log(0.1), Math.log(0.1)]))
    const large = entropyOf(Float32Array.from([Math.log(0.9), Math.log(0.9)]))
    expect(large).toBeGreaterThan(small)
    expect(entropyOf(Float32Array.from([0, 0]))).toBeCloseTo(2 * entropyOf(Float32Array.from([0])), 6)
  })
})

describe('sampleAction', () => {
  it('returns the mean when the noise source is zero', () => {
    const mean = Float32Array.from([0.5, -0.5])
    const out = new Float32Array(2)
    sampleAction(mean, Float32Array.from([0, 0]), out, () => 0)
    expect(out[0]).toBeCloseTo(0.5, 6)
    expect(out[1]).toBeCloseTo(-0.5, 6)
  })

  it('offsets by sigma times the noise', () => {
    const mean = Float32Array.from([0, 0])
    const out = new Float32Array(2)
    sampleAction(mean, Float32Array.from([Math.log(0.25), Math.log(0.25)]), out, () => 2)
    expect(out[0]).toBeCloseTo(0.5, 6)
  })
})

describe('clampLogStd', () => {
  it('confines log sigma to the configured band', () => {
    const ls = Float32Array.from([-99, 99])
    clampLogStd(ls)
    expect(ls[0]).toBeCloseTo(LOG_STD_MIN, 6)
    expect(ls[1]).toBeCloseTo(LOG_STD_MAX, 6)
  })
})
