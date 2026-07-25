import { describe, expect, it } from 'vitest'
import { Adam, clipGlobalNorm, Net } from '../../src/nd/net'

/** Scalar MSE loss over a fixed target, plus the analytic gradient via backprop. */
function lossAndGrad(net: Net, x: Float32Array, target: Float32Array) {
  net.zeroGrad()
  const y = net.forward(x)
  let loss = 0
  const dy = new Float32Array(y.length)
  for (let i = 0; i < y.length; i++) {
    const d = y[i] - target[i]
    loss += d * d / y.length
    dy[i] = 2 * d / y.length
  }
  net.backward(dy)
  return loss
}

describe('Net', () => {
  it('backprop matches central finite differences', () => {
    const net = new Net(4, [{ units: 6, act: 'tanh' }, { units: 3, act: 'linear' }], 'he')
    const x = Float32Array.from([0.3, -0.7, 0.1, 0.9])
    const target = Float32Array.from([0.2, -0.4, 0.6])

    lossAndGrad(net, x, target)
    const analytic = net.gradList().map(g => Float32Array.from(g))
    const params = net.paramList()

    const EPS = 1e-3
    let worst = 0
    for (let p = 0; p < params.length; p++) {
      for (let i = 0; i < params[p].length; i++) {
        const orig = params[p][i]
        params[p][i] = orig + EPS
        const hi = lossAndGrad(net, x, target)
        params[p][i] = orig - EPS
        const lo = lossAndGrad(net, x, target)
        params[p][i] = orig
        const numeric = (hi - lo) / (2 * EPS)
        // Weights/activations are Float32Array (single precision) so this network's finite
        // differences carry ~1e-4 absolute noise. A 1e-4 denominator floor lets that noise
        // dominate the relative error for near-zero-gradient parameters (dead units etc.);
        // 1e-2 keeps the check meaningful while absorbing that noise (verified empirically
        // over thousands of random seeds: worst case ~0.02, so 0.05 leaves comfortable margin
        // without hiding a real backprop bug, which would show errors near 1).
        const denom = Math.max(1e-2, Math.abs(numeric))
        worst = Math.max(worst, Math.abs(numeric - analytic[p][i]) / denom)
      }
    }
    expect(worst).toBeLessThan(0.05)
  })

  it('paramList and gradList line up in shape and order', () => {
    const net = new Net(3, [{ units: 5, act: 'relu' }, { units: 2, act: 'linear' }], 'xavier')
    const p = net.paramList()
    const g = net.gradList()
    expect(p.length).toBe(4)
    expect(g.length).toBe(4)
    for (let i = 0; i < p.length; i++) expect(g[i].length).toBe(p[i].length)
  })

  it('initialises identically from an identical seeded rng', () => {
    const seeded = (s: number) => () => {
      s = (s * 1103515245 + 12345) & 0x7fffffff
      return s / 0x7fffffff
    }
    const specs = [{ units: 5, act: 'tanh' as const }, { units: 2, act: 'linear' as const }]
    const a = new Net(4, specs, 'he', seeded(1))
    const b = new Net(4, specs, 'he', seeded(1))
    const c = new Net(4, specs, 'he', seeded(2))
    expect(Array.from(a.layers[0].weights)).toEqual(Array.from(b.layers[0].weights))
    expect(Array.from(a.layers[0].weights)).not.toEqual(Array.from(c.layers[0].weights))
  })
})

describe('Adam', () => {
  it('minimises a quadratic', () => {
    const w = Float32Array.from([5, -3])
    const opt = new Adam([w], 0.1)
    for (let i = 0; i < 500; i++) {
      const g = Float32Array.from([2 * w[0], 2 * w[1]])
      opt.step([g])
    }
    expect(Math.abs(w[0])).toBeLessThan(0.01)
    expect(Math.abs(w[1])).toBeLessThan(0.01)
  })
})

describe('clipGlobalNorm', () => {
  it('leaves small gradients untouched and returns the norm', () => {
    const g = [Float32Array.from([0.3, 0.4])]
    const norm = clipGlobalNorm(g, 10)
    expect(norm).toBeCloseTo(0.5, 6)
    expect(g[0][0]).toBeCloseTo(0.3, 6)
  })

  it('rescales gradients above the threshold', () => {
    const g = [Float32Array.from([3, 4])]
    const norm = clipGlobalNorm(g, 1)
    expect(norm).toBeCloseTo(5, 6)
    expect(g[0][0]).toBeCloseTo(0.6, 5)
    expect(g[0][1]).toBeCloseTo(0.8, 5)
  })
})
