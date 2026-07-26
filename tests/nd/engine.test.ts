import { describe, expect, it } from 'vitest'
import { CARS, Engine, EngineConfig } from '../../src/nd/engine'

function cfg(over: Partial<EngineConfig> = {}): EngineConfig {
  return {
    arch: [{ units: 24, act: 'tanh' }, { units: 16, act: 'tanh' }],
    init: 'he',
    beams: 16, fov: 3.4, range: 620,
    trackName: 'Winding', obstacleDensity: 0.06, obstacleSeed: 1,
    lr: 3e-4, gamma: 0.99, lam: 0.95, clip: 0.2,
    valueCoef: 0.5, entCoef: 0.01,
    rolloutSteps: 16, epochs: 2, minibatch: 32,
    showTrails: true, learning: true,
    ...over
  }
}

function snapshotWeights(e: Engine) {
  return [
    ...e.policy.paramList().map(p => Float32Array.from(p)),
    ...e.value.paramList().map(p => Float32Array.from(p)),
    Float32Array.from(e.logStd)
  ]
}

function identical(a: Float32Array[], b: Float32Array[]) {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i].length !== b[i].length) return false
    for (let j = 0; j < a[i].length; j++) if (a[i][j] !== b[i][j]) return false
  }
  return true
}

describe('Engine setup', () => {
  it('spawns the configured number of cars on the track', () => {
    const e = new Engine(cfg(), 1)
    expect(e.cars.length).toBe(CARS)
    expect(e.track.N).toBe(700)
    expect(e.cones.length).toBeGreaterThan(0)
  })

  it('sizes the policy input to beams + 3 and the output to 2', () => {
    const e = new Engine(cfg({ beams: 10 }), 1)
    expect(e.policy.inSize).toBe(13)
    expect(e.policy.layers[e.policy.layers.length - 1].outSize).toBe(2)
    expect(e.value.layers[e.value.layers.length - 1].outSize).toBe(1)
    expect(e.logStd.length).toBe(2)
  })

  it('runs a single car in frozen mode and all cars when learning', () => {
    expect(new Engine(cfg({ learning: false }), 1).activeCars()).toBe(1)
    expect(new Engine(cfg({ learning: true }), 1).activeCars()).toBe(CARS)
  })
})

describe('Frozen mode', () => {
  it('leaves every weight bit-identical', () => {
    const e = new Engine(cfg({ learning: false }), 7)
    const before = snapshotWeights(e)
    for (let i = 0; i < 4000; i++) e.tick(1)
    e.finishUpdate()
    expect(identical(before, snapshotWeights(e))).toBe(true)
    expect(e.snaps.length).toBe(0)
    expect(e.update).toBe(0)
  })

  it('still drives the car', () => {
    const e = new Engine(cfg({ learning: false }), 7)
    const x0 = e.cars[0].x, y0 = e.cars[0].y
    for (let i = 0; i < 200; i++) e.tick(1)
    expect(Math.hypot(e.cars[0].x - x0, e.cars[0].y - y0)).toBeGreaterThan(1)
  })

  it('is deterministic — two frozen runs from one policy match exactly', () => {
    const a = new Engine(cfg({ learning: false }), 3)
    const b = new Engine(cfg({ learning: false }), 3)
    for (let i = 0; i < 300; i++) { a.tick(1); b.tick(1) }
    expect(a.cars[0].x).toBe(b.cars[0].x)
    expect(a.cars[0].y).toBe(b.cars[0].y)
  })
})

describe('Learning mode', () => {
  it('completes an update and records a snapshot', () => {
    const e = new Engine(cfg(), 5)
    for (let i = 0; i < 16; i++) e.tick(1)
    expect(e.phase).toBe('update')
    e.finishUpdate()
    expect(e.phase).toBe('collect')
    expect(e.update).toBe(1)
    expect(e.snaps.length).toBe(1)
  })

  it('changes weights during an update', () => {
    const e = new Engine(cfg(), 5)
    const before = snapshotWeights(e)
    for (let i = 0; i < 16; i++) e.tick(1)
    e.finishUpdate()
    expect(identical(before, snapshotWeights(e))).toBe(false)
  })

  it('records the statistics the UI reads', () => {
    const e = new Engine(cfg(), 5)
    for (let i = 0; i < 16; i++) e.tick(1)
    e.finishUpdate()
    const s = e.snaps[0]
    expect(Number.isFinite(s.meanReturn)).toBe(true)
    expect(Number.isFinite(s.policyLoss)).toBe(true)
    expect(Number.isFinite(s.valueLoss)).toBe(true)
    expect(s.sigma.length).toBe(2)
    expect(s.grads.length).toBe(e.policy.layers.length)
    expect(s.hist.length).toBe(e.policy.layers.length)
    expect(s.clipFrac).toBeGreaterThanOrEqual(0)
    expect(s.clipFrac).toBeLessThanOrEqual(1)
  })

  it('produces identical weights whether the update is chunked or not', () => {
    const a = new Engine(cfg(), 9)
    const b = new Engine(cfg(), 9)
    for (let i = 0; i < 16; i++) { a.tick(1); b.tick(1) }
    a.finishUpdate()
    while (b.phase === 'update') b.pumpUpdate(0) // one minibatch per call
    expect(identical(snapshotWeights(a), snapshotWeights(b))).toBe(true)
  })

  it('keeps sigma inside its configured band', () => {
    const e = new Engine(cfg({ entCoef: 5 }), 5)
    for (let r = 0; r < 6; r++) {
      for (let i = 0; i < 16; i++) e.tick(1)
      e.finishUpdate()
    }
    for (const v of e.logStd) {
      expect(v).toBeLessThanOrEqual(Math.log(1.0) + 1e-6)
      expect(v).toBeGreaterThanOrEqual(Math.log(0.05) - 1e-6)
    }
  })
})

describe('Episodes', () => {
  it('resets a car that leaves the track', () => {
    const e = new Engine(cfg(), 2)
    const car = e.cars[0]
    car.x = -100000
    car.y = -100000
    car.epSteps = 5
    e.tick(1)
    expect(e.cars[0].epSteps).toBeLessThanOrEqual(1)
  })

  it('truncates at the episode cap', () => {
    const e = new Engine(cfg({ learning: false }), 2)
    for (let i = 0; i < 2600; i++) e.tick(1)
    expect(e.cars[0].epSteps).toBeLessThanOrEqual(1200)
  })
})

describe('Live config changes', () => {
  it('applies a learning-rate change from cfg on the very next update, without a rebuild', () => {
    const a = new Engine(cfg(), 5)
    const b = new Engine(cfg(), 5)
    for (let i = 0; i < 16; i++) { a.tick(1); b.tick(1) }
    expect(a.phase).toBe('update')
    expect(b.phase).toBe('update')
    // Same seed, same rollout so far -> identical trajectories. Only b's lr changes, and only
    // in cfg — the Adam instances were already constructed with the old lr.
    b.cfg.lr = a.cfg.lr * 10
    a.finishUpdate()
    b.finishUpdate()
    expect(identical(snapshotWeights(a), snapshotWeights(b))).toBe(false)
  })

  it('resizes the rollout buffer to match cfg.rolloutSteps at the next safe reset point', () => {
    const e = new Engine(cfg({ rolloutSteps: 8 }), 5)
    for (let i = 0; i < 8; i++) e.tick(1)
    e.finishUpdate()
    expect(e.snaps.length).toBe(1)
    expect((e as any).buf.steps).toBe(8)

    // Change takes effect only once the in-flight buffer is genuinely empty again — this
    // rollout still completes at the old size.
    e.cfg.rolloutSteps = 32
    for (let i = 0; i < 8; i++) e.tick(1)
    e.finishUpdate()
    expect(e.snaps.length).toBe(2)
    expect((e as any).buf.steps).toBe(32)

    // The next rollout actually requires the new capacity, and training stays healthy.
    for (let i = 0; i < 32; i++) e.tick(1)
    expect(e.phase).toBe('update')
    e.finishUpdate()
    expect(e.snaps.length).toBe(3)
    for (const s of e.snaps) {
      expect(Number.isFinite(s.meanReturn)).toBe(true)
      expect(Number.isFinite(s.policyLoss)).toBe(true)
      expect(Number.isFinite(s.valueLoss)).toBe(true)
    }
  })
})

describe('World changes', () => {
  it('regenerates obstacles without touching the policy', () => {
    const e = new Engine(cfg(), 4)
    const before = snapshotWeights(e)
    const first = e.cones.length
    e.regenerateObstacles(99)
    expect(e.cones.length).toBeGreaterThan(0)
    expect(first).toBeGreaterThan(0)
    expect(identical(before, snapshotWeights(e))).toBe(true)
  })

  it('rebuilds the nets and clears history on rebuild', () => {
    const e = new Engine(cfg(), 4)
    for (let i = 0; i < 16; i++) e.tick(1)
    e.finishUpdate()
    e.rebuild()
    expect(e.update).toBe(0)
    expect(e.snaps.length).toBe(0)
    expect(e.phase).toBe('collect')
  })
})

describe('Serialisation', () => {
  it('round-trips weights and sigma', () => {
    const e = new Engine(cfg(), 6)
    for (let i = 0; i < 16; i++) e.tick(1)
    e.finishUpdate()
    const json = JSON.parse(JSON.stringify(e.toJSON())) as any
    const w0 = e.policy.layers[0].weights[0]
    const ls0 = e.logStd[0]
    e.rebuild()
    e.loadWeights(json.layers, json.logStd)
    expect(e.policy.layers[0].weights[0]).toBeCloseTo(w0, 6)
    expect(e.logStd[0]).toBeCloseTo(ls0, 6)
  })

  it('round-trips the value network, so an imported model resumes with a trained critic', () => {
    const e = new Engine(cfg(), 6)
    for (let i = 0; i < 16; i++) e.tick(1)
    e.finishUpdate()
    const json = JSON.parse(JSON.stringify(e.toJSON())) as any
    expect(json.valueLayers.length).toBe(e.value.layers.length)
    const vw0 = e.value.layers[0].weights[0]
    const vb0 = e.value.layers[0].biases[0]
    // Sanity check the fixture actually exercises the bug: a fresh rebuild's critic must differ
    // from the trained one, otherwise this test can't tell "restored" from "still random".
    e.rebuild()
    expect(e.value.layers[0].weights[0]).not.toBeCloseTo(vw0, 6)

    e.loadWeights(json.layers, json.logStd, json.valueLayers)
    expect(e.value.layers[0].weights[0]).toBeCloseTo(vw0, 6)
    expect(e.value.layers[0].biases[0]).toBeCloseTo(vb0, 6)
  })

  it('loads an old export with no value network without throwing, keeping the policy restore intact', () => {
    const e = new Engine(cfg(), 6)
    for (let i = 0; i < 16; i++) e.tick(1)
    e.finishUpdate()
    const json = JSON.parse(JSON.stringify(e.toJSON())) as any
    const w0 = e.policy.layers[0].weights[0]
    e.rebuild()
    expect(() => e.loadWeights(json.layers, json.logStd)).not.toThrow()
    expect(e.policy.layers[0].weights[0]).toBeCloseTo(w0, 6)
  })
})
