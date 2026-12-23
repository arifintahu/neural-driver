// Orchestrates eight parallel cars, PPO rollout collection, and chunked updates.

import { Adam, clipGlobalNorm, Init, LayerSpec, Net, randn } from '../core/net'
import { arcAdvance, buildTrack, lateral, nearest, Track } from './track'
import { Cone, ConeField, generateCones, mulberry32 } from './world'
import { CAR_RADIUS, Car, readSensors, SensorCfg, spawnCar, stepCar } from './car'
import {
  ACT_DIM, Batch, clampLogStd, computeGAE, logProbOf, LOG_STD_INIT,
  policyMean, ppoGrads, RolloutBuffer, sampleAction
} from '../core/ppo'

export const CARS = 8
export const EPISODE_CAP = 1200
const DT = 0.02
const OFF_TRACK_MARGIN = 10

export type EngineConfig = {
  arch: LayerSpec[]
  init: Init
  beams: number; fov: number; range: number
  trackName: string; obstacleDensity: number; obstacleSeed: number
  lr: number; gamma: number; lam: number; clip: number
  valueCoef: number; entCoef: number
  rolloutSteps: number; epochs: number; minibatch: number
  showTrails: boolean
  learning: boolean
}

export type Snapshot = {
  update: number
  meanReturn: number
  meanEpisodeLength: number
  policyLoss: number
  valueLoss: number
  entropy: number
  sigma: number[]
  approxKL: number
  clipFrac: number
  lr: number
  grads: number[]
  hist: Float32Array[]
  hist0: Float32Array[]
  weights: Float32Array[]
}

export type Live = {
  speed: number; lat: number; prog: number; epReturn: number
  conesHit: number; action: number[]; sigma: number[]; obs: Float32Array | null
}

/** Running standard deviation of the discounted return, used to keep reward scale stable. */
class RunningStd {
  private mean = 0
  private m2 = 0
  private n = 0
  push(x: number) {
    this.n++
    const d = x - this.mean
    this.mean += d / this.n
    this.m2 += d * (x - this.mean)
  }
  get std() { return this.n > 1 ? Math.sqrt(this.m2 / (this.n - 1)) : 1 }
}

type UpdateJob = {
  batch: Batch
  order: Int32Array
  pass: number
  cursor: number
  minibatches: number
  acc: { policyLoss: number; valueLoss: number; entropy: number; approxKL: number; clipFrac: number; count: number }
  grads: Float64Array
}

export class Engine {
  track!: Track
  cones: Cone[] = []
  field!: ConeField
  cars: Car[] = []
  focus = 0

  policy!: Net
  value!: Net
  logStd!: Float32Array
  private logStdGrad = new Float32Array(ACT_DIM)
  private policyOpt!: Adam
  private valueOpt!: Adam

  update = 0
  snaps: Snapshot[] = []
  phase: 'collect' | 'update' = 'collect'
  paths: number[][] = []

  live: Live = {
    speed: 0, lat: 0, prog: 0, epReturn: 0, conesHit: 0,
    action: [0, 0], sigma: [0.6, 0.6], obs: null
  }

  private buf!: RolloutBuffer
  private job: UpdateJob | null = null
  private rng: () => number
  private randn: () => number
  private retAcc: Float32Array
  private retStd = new RunningStd()
  private epReturns: number[] = []
  private epLengths: number[] = []
  private conesHit = 0

  constructor(public cfg: EngineConfig, seed = 1) {
    this.rng = mulberry32(seed)
    this.randn = () => randn(this.rng)
    this.retAcc = new Float32Array(CARS)
    this.buildWorld()
    this.rebuild()
  }

  // ---------- setup ----------

  activeCars() { return this.cfg.learning ? CARS : 1 }

  private sensorCfg(): SensorCfg {
    return { beams: this.cfg.beams, fov: this.cfg.fov, range: this.cfg.range }
  }

  private buildWorld() {
    this.track = buildTrack(this.cfg.trackName)
    this.cones = generateCones(this.track, this.cfg.obstacleDensity, this.cfg.obstacleSeed)
    this.field = new ConeField(this.cones)
    this.cars = []
    for (let i = 0; i < CARS; i++) this.cars.push(spawnCar(this.track, this.rng))
    this.paths = []
  }

  /** Fresh networks and cleared history. */
  rebuild() {
    const inSize = this.cfg.beams + 3
    // The seeded rng is passed through so two engines with the same seed are identical.
    this.policy = new Net(inSize, [...this.cfg.arch, { units: ACT_DIM, act: 'linear' }], this.cfg.init, this.rng)
    this.value = new Net(inSize, [...this.cfg.arch, { units: 1, act: 'linear' }], this.cfg.init, this.rng)
    this.logStd = new Float32Array(ACT_DIM).fill(LOG_STD_INIT)
    this.policyOpt = new Adam([...this.policy.paramList(), this.logStd], this.cfg.lr)
    this.valueOpt = new Adam(this.value.paramList(), this.cfg.lr)
    this.buf = new RolloutBuffer(CARS, this.cfg.rolloutSteps)
    this.job = null
    this.phase = 'collect'
    this.update = 0
    this.snaps = []
    this.epReturns = []
    this.epLengths = []
    this.conesHit = 0
    this.retAcc.fill(0)
    this.retStd = new RunningStd()
    for (let i = 0; i < CARS; i++) this.cars[i] = spawnCar(this.track, this.rng)
  }

  setTrack(name: string) {
    this.cfg.trackName = name
    this.buildWorld()
    this.buf.reset()
    this.syncBufferCapacity()
    this.phase = 'collect'
    this.job = null
  }

  regenerateObstacles(seed: number) {
    this.cfg.obstacleSeed = seed
    this.cones = generateCones(this.track, this.cfg.obstacleDensity, seed)
    this.field = new ConeField(this.cones)
    this.buf.reset()
    this.syncBufferCapacity()
    this.phase = 'collect'
    this.job = null
    for (let i = 0; i < CARS; i++) this.cars[i] = spawnCar(this.track, this.rng)
  }

  /** Reallocates the rollout buffer to match `cfg.rolloutSteps` if it has changed since the
   *  buffer was built. Only safe to call when every lane is empty (right after `buf.reset()`),
   *  since resizing a buffer with in-flight data would corrupt the current rollout. */
  private syncBufferCapacity() {
    if (this.buf.steps !== this.cfg.rolloutSteps) {
      this.buf = new RolloutBuffer(CARS, this.cfg.rolloutSteps)
    }
  }

  // ---------- stepping ----------

  tick(n: number) {
    for (let i = 0; i < n; i++) {
      if (this.phase === 'update') return
      this.collectStep()
      if (this.cfg.learning && this.buf.full) this.beginUpdate()
    }
  }

  private collectStep() {
    // Guards the focus/activeCars invariant: if activeCars() ever shrinks (e.g. a future
    // change that toggles frozen mode with a non-zero focus), keep focus pointing at a live car.
    if (this.focus >= this.activeCars()) this.focus = 0
    const active = this.activeCars()
    const mean = new Float32Array(ACT_DIM)
    const u = new Float32Array(ACT_DIM)

    for (let ci = 0; ci < active; ci++) {
      const car = this.cars[ci]
      const obs = readSensors(this.track, this.field, car, this.sensorCfg())
      policyMean(this.policy, obs, mean)

      if (this.cfg.learning) {
        sampleAction(mean, this.logStd, u, this.randn)
      } else {
        u.set(mean)
      }
      const steer = Math.max(-1, Math.min(1, u[0]))
      const pedal = Math.max(-1, Math.min(1, u[1]))

      const x0 = car.x, y0 = car.y, idx0 = car.idx, prevSteer = car.prevSteer
      const val = this.cfg.learning ? this.value.forward(obs)[0] : 0
      stepCar(car, steer, pedal, DT)
      car.idx = nearest(this.track, car.x, car.y)

      // reward
      const advance = arcAdvance(this.track, idx0, x0, y0, car.x, car.y)
      let rew = 100 * advance / this.track.lapLength
      rew -= 0.001
      rew -= 0.01 * Math.abs(steer - prevSteer)

      const lat = lateral(this.track, car.x, car.y)
      const offTrack = Math.abs(lat) > this.track.half + OFF_TRACK_MARGIN
      const hitCone = this.field.hits(car.x, car.y, CAR_RADIUS)
      if (offTrack || hitCone) rew -= 1
      if (hitCone) this.conesHit++

      const terminated = offTrack || hitCone
      const truncated = !terminated && car.epSteps >= EPISODE_CAP
      car.epReturn += rew

      if (ci === this.focus) {
        this.live.speed = car.speed
        this.live.lat = lat
        this.live.prog = car.idx / this.track.N
        this.live.epReturn = car.epReturn
        this.live.conesHit = this.conesHit
        this.live.action = [steer, pedal]
        this.live.sigma = [Math.exp(this.logStd[0]), Math.exp(this.logStd[1])]
        this.live.obs = obs
      }

      if (this.cfg.learning) {
        // Reward scaling by the running std of the discounted return.
        this.retAcc[ci] = this.cfg.gamma * this.retAcc[ci] + rew
        this.retStd.push(this.retAcc[ci])
        const scaled = rew / (this.retStd.std + 1e-8)
        let bootVal = 0
        if (truncated) {
          const nextObs = readSensors(this.track, this.field, car, this.sensorCfg())
          bootVal = this.value.forward(nextObs)[0]
        }
        this.buf.push(ci, obs, u, logProbOf(u, mean, this.logStd), val, scaled, terminated, truncated, bootVal)
      }

      if (terminated || truncated) {
        this.epReturns.push(car.epReturn)
        this.epLengths.push(car.epSteps)
        if (this.epReturns.length > 200) { this.epReturns.shift(); this.epLengths.shift() }
        if (this.cfg.showTrails && ci === this.focus && car.path.length > 8) {
          this.paths.push(car.path.slice())
          if (this.paths.length > 6) this.paths.shift()
        }
        this.retAcc[ci] = 0
        this.cars[ci] = spawnCar(this.track, this.rng)
      }
    }
  }

  // ---------- PPO update ----------

  private beginUpdate() {
    const obs: Float32Array[] = []
    const act: Float32Array[] = []
    const logpOld: number[] = []
    const adv: number[] = []
    const ret: number[] = []

    for (let ci = 0; ci < CARS; ci++) {
      const lane = this.buf.lanes[ci]
      const car = this.cars[ci]
      const nextObs = readSensors(this.track, this.field, car, this.sensorCfg())
      const lastVal = this.value.forward(nextObs)[0]
      const { adv: a, ret: r } = computeGAE(lane, lastVal, this.cfg.gamma, this.cfg.lam)
      for (let t = 0; t < lane.n; t++) {
        obs.push(lane.obs[t]); act.push(lane.act[t])
        logpOld.push(lane.logp[t]); adv.push(a[t]); ret.push(r[t])
      }
    }

    const n = obs.length
    const order = new Int32Array(n)
    for (let i = 0; i < n; i++) order[i] = i

    this.job = {
      batch: {
        obs, act,
        logpOld: Float32Array.from(logpOld),
        adv: Float32Array.from(adv),
        ret: Float32Array.from(ret)
      },
      order,
      pass: 0,
      cursor: 0,
      minibatches: 0,
      acc: { policyLoss: 0, valueLoss: 0, entropy: 0, approxKL: 0, clipFrac: 0, count: 0 },
      grads: new Float64Array(this.policy.layers.length)
    }
    this.shuffle(order)
    this.phase = 'update'
  }

  private shuffle(a: Int32Array) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = (this.rng() * (i + 1)) | 0
      const t = a[i]; a[i] = a[j]; a[j] = t
    }
  }

  /** Processes minibatches until the time budget is spent. Budget 0 does exactly one. */
  pumpUpdate(budgetMs: number) {
    if (!this.job) return
    const start = performance.now()
    do {
      this.runMinibatch()
      if (!this.job) return
    } while (performance.now() - start < budgetMs)
  }

  finishUpdate() {
    while (this.phase === 'update') this.pumpUpdate(0)
  }

  private runMinibatch() {
    const job = this.job!
    // Picks up a config change made mid-training without needing a rebuild (which would
    // discard learned weights).
    this.policyOpt.lr = this.cfg.lr
    this.valueOpt.lr = this.cfg.lr
    const { batch, order } = job
    const n = order.length
    const end = Math.min(n, job.cursor + this.cfg.minibatch)

    const idx: number[] = []
    for (let i = job.cursor; i < end; i++) idx.push(order[i])

    // Advantage normalisation is per minibatch.
    let mean = 0
    for (const i of idx) mean += batch.adv[i]
    mean /= idx.length
    let varSum = 0
    for (const i of idx) varSum += (batch.adv[i] - mean) ** 2
    const std = Math.sqrt(varSum / Math.max(1, idx.length)) + 1e-8

    const mb: Batch = {
      obs: idx.map(i => batch.obs[i]),
      act: idx.map(i => batch.act[i]),
      logpOld: Float32Array.from(idx.map(i => batch.logpOld[i])),
      adv: Float32Array.from(idx.map(i => (batch.adv[i] - mean) / std)),
      ret: Float32Array.from(idx.map(i => batch.ret[i]))
    }

    const stats = ppoGrads(this.policy, this.value, this.logStd, this.logStdGrad, mb, {
      clip: this.cfg.clip, valueCoef: this.cfg.valueCoef, entCoef: this.cfg.entCoef
    })

    // Intentionally the pre-clip gradient norm: a post-clip norm would read ~constant at the
    // clip threshold whenever clipping engages, which is less useful for spotting instability.
    for (let li = 0; li < this.policy.layers.length; li++) {
      const gW = this.policy.layers[li].gW
      let sq = 0
      for (let i = 0; i < gW.length; i++) sq += gW[i] * gW[i]
      job.grads[li] += Math.sqrt(sq / gW.length)
    }

    const pg = [...this.policy.gradList(), this.logStdGrad]
    clipGlobalNorm(pg, 0.5)
    this.policyOpt.step(pg)
    clampLogStd(this.logStd)

    const vg = this.value.gradList()
    clipGlobalNorm(vg, 0.5)
    this.valueOpt.step(vg)

    job.acc.policyLoss += stats.policyLoss
    job.acc.valueLoss += stats.valueLoss
    job.acc.entropy += stats.entropy
    job.acc.approxKL += stats.approxKL
    job.acc.clipFrac += stats.clipFrac
    job.acc.count++
    job.minibatches++

    job.cursor = end
    if (job.cursor >= n) {
      job.pass++
      job.cursor = 0
      this.shuffle(order)
      if (job.pass >= this.cfg.epochs) this.endUpdate()
    }
  }

  private endUpdate() {
    const job = this.job!
    const c = Math.max(1, job.acc.count)
    const mean = (a: number[]) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0

    this.snaps.push({
      update: this.update,
      meanReturn: mean(this.epReturns),
      meanEpisodeLength: mean(this.epLengths),
      policyLoss: job.acc.policyLoss / c,
      valueLoss: job.acc.valueLoss / c,
      entropy: job.acc.entropy / c,
      sigma: [Math.exp(this.logStd[0]), Math.exp(this.logStd[1])],
      approxKL: job.acc.approxKL / c,
      clipFrac: job.acc.clipFrac / c,
      lr: this.cfg.lr,
      grads: Array.from(job.grads, g => g / Math.max(1, job.minibatches)),
      hist: this.policy.layers.map(l => histOf(l.weights)),
      hist0: this.policy.layers.map(l => histOf(l.init0)),
      weights: this.policy.layers.map(l => Float32Array.from(l.weights))
    })
    if (this.snaps.length > 220) this.snaps.shift()

    this.update++
    this.job = null
    this.phase = 'collect'
    this.buf.reset()
    this.syncBufferCapacity()
  }

  // ---------- readouts and io ----------

  snapAt(scrub: number): Snapshot | null {
    if (scrub >= 0 && this.snaps[scrub]) return this.snaps[scrub]
    return this.snaps[this.snaps.length - 1] || null
  }

  inputSize() { return this.cfg.beams + 3 }

  toJSON() {
    return {
      inSize: this.policy.inSize,
      logStd: Array.from(this.logStd),
      layers: this.policy.layers.map(l => ({
        in: l.inSize, out: l.outSize, activation: l.activation,
        weights: Array.from(l.weights), biases: Array.from(l.biases)
      })),
      valueLayers: this.value.layers.map(l => ({
        in: l.inSize, out: l.outSize, activation: l.activation,
        weights: Array.from(l.weights), biases: Array.from(l.biases)
      }))
    }
  }

  loadWeights(
    layers: { weights: number[]; biases: number[] }[],
    logStd?: number[],
    valueLayers?: { weights: number[]; biases: number[] }[]
  ) {
    layers.forEach((l, i) => {
      const target = this.policy.layers[i]
      if (!target || target.weights.length !== l.weights.length) return
      target.weights.set(l.weights)
      target.biases.set(l.biases)
    })
    if (logStd && logStd.length === ACT_DIM) {
      this.logStd.set(logStd)
      clampLogStd(this.logStd)
    }
    // valueLayers is absent on older exports — fall back to the freshly rebuilt (random) critic
    // rather than throwing, so old model files stay loadable.
    if (valueLayers) {
      valueLayers.forEach((l, i) => {
        const target = this.value.layers[i]
        if (!target || target.weights.length !== l.weights.length) return
        target.weights.set(l.weights)
        target.biases.set(l.biases)
      })
    }
  }
}

const HIST_BINS = 26
const HIST_RANGE = 1.3

/** Normalised histogram of a weight matrix over [-1.3, +1.3]. */
export function histOf(w: Float32Array): Float32Array {
  const bins = new Float32Array(HIST_BINS)
  for (let i = 0; i < w.length; i++) {
    const clamped = Math.max(-HIST_RANGE, Math.min(HIST_RANGE - 1e-4, w[i]))
    bins[Math.floor((clamped + HIST_RANGE) / (HIST_RANGE * 2) * HIST_BINS)]++
  }
  let m = 1
  for (let i = 0; i < HIST_BINS; i++) m = Math.max(m, bins[i])
  for (let i = 0; i < HIST_BINS; i++) bins[i] /= m
  return bins
}
