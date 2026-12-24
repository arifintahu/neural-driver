import { describe, expect, it } from 'vitest'
import { computeGAE, Lane, RolloutBuffer } from '../../src/core/ppo'

function lane(rew: number[], val: number[], opts: {
  terminated?: number[]; truncated?: number[]; bootVal?: number[]
} = {}): Lane {
  const n = rew.length
  return {
    obs: [], act: [],
    logp: new Float32Array(n),
    val: Float32Array.from(val),
    rew: Float32Array.from(rew),
    terminated: Uint8Array.from(opts.terminated ?? new Array(n).fill(0)),
    truncated: Uint8Array.from(opts.truncated ?? new Array(n).fill(0)),
    bootVal: Float32Array.from(opts.bootVal ?? new Array(n).fill(0)),
    n
  }
}

describe('computeGAE', () => {
  it('matches a hand-worked 3-step rollout with no boundaries', () => {
    // gamma 0.9, lambda 0.5, lastVal 2.0
    // t2: delta = 3 + 0.9*2.0 - 1.5 = 3.3          adv = 3.3
    // t1: delta = 2 + 0.9*1.5 - 1.0 = 2.35         adv = 2.35 + 0.45*3.3   = 3.835
    // t0: delta = 1 + 0.9*1.0 - 0.5 = 1.4          adv = 1.4  + 0.45*3.835 = 3.12575
    const { adv, ret } = computeGAE(lane([1, 2, 3], [0.5, 1.0, 1.5]), 2.0, 0.9, 0.5)
    expect(adv[2]).toBeCloseTo(3.3, 5)
    expect(adv[1]).toBeCloseTo(3.835, 5)
    expect(adv[0]).toBeCloseTo(3.12575, 5)
    expect(ret[0]).toBeCloseTo(3.62575, 5)
    expect(ret[2]).toBeCloseTo(4.8, 5)
  })

  it('ignores lastVal and zeroes the bootstrap on termination', () => {
    // t1 terminated: delta = 2 + 0 - 1.0 = 1.0
    // t0:            delta = 1 + 0.9*1.0 - 0.5 = 1.4, adv = 1.4 + 0.45*1.0 = 1.85
    const l = lane([1, 2], [0.5, 1.0], { terminated: [0, 1] })
    const { adv, ret } = computeGAE(l, 99, 0.9, 0.5)
    expect(adv[1]).toBeCloseTo(1.0, 5)
    expect(adv[0]).toBeCloseTo(1.85, 5)
    expect(ret[1]).toBeCloseTo(2.0, 5)
  })

  it('bootstraps from bootVal on truncation', () => {
    // t1 truncated with bootVal 5.0: delta = 2 + 0.9*5.0 - 1.0 = 5.5
    // t0: adv = 1.4 + 0.45*5.5 = 3.875
    const l = lane([1, 2], [0.5, 1.0], { truncated: [0, 1], bootVal: [0, 5.0] })
    const { adv } = computeGAE(l, 99, 0.9, 0.5)
    expect(adv[1]).toBeCloseTo(5.5, 5)
    expect(adv[0]).toBeCloseTo(3.875, 5)
  })

  it('cuts the advantage chain at a termination in the middle', () => {
    const clean = computeGAE(lane([1, 1, 1], [0, 0, 0]), 0, 0.9, 0.9)
    const cut = computeGAE(lane([1, 1, 1], [0, 0, 0], { terminated: [0, 1, 0] }), 0, 0.9, 0.9)
    expect(cut.adv[0]).toBeLessThan(clean.adv[0])
    expect(cut.adv[1]).toBeCloseTo(1, 5)
  })

  it('treats termination and truncation differently', () => {
    const term = computeGAE(lane([0], [0], { terminated: [1] }), 0, 0.99, 0.95)
    const trunc = computeGAE(lane([0], [0], { truncated: [1], bootVal: [10] }), 0, 0.99, 0.95)
    expect(term.adv[0]).toBeCloseTo(0, 5)
    expect(trunc.adv[0]).toBeCloseTo(9.9, 5)
  })
})

describe('RolloutBuffer', () => {
  it('fills only when every lane is full', () => {
    const buf = new RolloutBuffer(2, 2)
    const o = new Float32Array(3), a = new Float32Array(2)
    expect(buf.full).toBe(false)
    buf.push(0, o, a, 0, 0, 1, false, false, 0)
    buf.push(0, o, a, 0, 0, 1, false, false, 0)
    expect(buf.full).toBe(false)
    buf.push(1, o, a, 0, 0, 1, false, false, 0)
    buf.push(1, o, a, 0, 0, 1, false, false, 0)
    expect(buf.full).toBe(true)
  })

  it('stores copies, not references to caller buffers', () => {
    const buf = new RolloutBuffer(1, 1)
    const o = Float32Array.from([1, 2, 3])
    const a = Float32Array.from([0.5, -0.5])
    buf.push(0, o, a, 0, 0, 0, false, false, 0)
    o[0] = 99
    a[0] = 99
    expect(buf.lanes[0].obs[0][0]).toBe(1)
    expect(buf.lanes[0].act[0][0]).toBeCloseTo(0.5, 6)
  })

  it('empties on reset', () => {
    const buf = new RolloutBuffer(1, 1)
    buf.push(0, new Float32Array(3), new Float32Array(2), 0, 0, 0, false, false, 0)
    buf.reset()
    expect(buf.full).toBe(false)
    expect(buf.lanes[0].n).toBe(0)
  })

  it('throws instead of silently dropping a push once a lane is full', () => {
    const buf = new RolloutBuffer(1, 1)
    const o = new Float32Array(3), a = new Float32Array(2)
    buf.push(0, o, a, 0, 0, 0, false, false, 0)
    expect(() => buf.push(0, o, a, 0, 0, 0, false, false, 0)).toThrow(/lane 0/)
  })
})
