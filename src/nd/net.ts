// Dense layers, hand-written backprop, and an Adam optimiser.

export type Act = 'relu' | 'tanh' | 'sigmoid' | 'linear'
export type Init = 'he' | 'xavier' | 'uniform'
export type LayerSpec = { units: number; act: Act }

export const ACTS: Act[] = ['relu', 'tanh', 'sigmoid', 'linear']

/** Standard normal. Takes an explicit uniform source so weight init can be seeded. */
export function randn(rng: () => number = Math.random) {
  let u = 0, v = 0
  while (u === 0) u = rng()
  while (v === 0) v = rng()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

function actF(a: Act, z: Float32Array, out: Float32Array) {
  for (let i = 0; i < z.length; i++) {
    const v = z[i]
    out[i] = a === 'relu' ? (v > 0 ? v : 0) : a === 'tanh' ? Math.tanh(v) : a === 'sigmoid' ? 1 / (1 + Math.exp(-v)) : v
  }
}

function actB(a: Act, z: Float32Array, y: Float32Array, dy: Float32Array, out: Float32Array) {
  for (let i = 0; i < z.length; i++) {
    const v = z[i]
    out[i] = a === 'relu' ? (v > 0 ? dy[i] : 0) : a === 'tanh' ? (1 - y[i] * y[i]) * dy[i] : a === 'sigmoid' ? y[i] * (1 - y[i]) * dy[i] : dy[i]
  }
}

export class Layer {
  weights: Float32Array
  biases: Float32Array
  z: Float32Array
  y: Float32Array
  dz: Float32Array
  dx: Float32Array
  gW: Float32Array
  gB: Float32Array
  init0: Float32Array
  x: Float32Array

  constructor(public inSize: number, public outSize: number, public activation: Act, init: Init,
              rng: () => number = Math.random) {
    this.weights = new Float32Array(inSize * outSize)
    this.biases = new Float32Array(outSize)
    this.z = new Float32Array(outSize)
    this.y = new Float32Array(outSize)
    this.dz = new Float32Array(outSize)
    this.dx = new Float32Array(inSize)
    this.gW = new Float32Array(inSize * outSize)
    this.gB = new Float32Array(outSize)
    this.init0 = new Float32Array(inSize * outSize)
    this.x = new Float32Array(inSize)
    this.reinit(init, rng)
  }

  reinit(init: Init, rng: () => number = Math.random) {
    const s = init === 'xavier' ? Math.sqrt(1 / this.inSize) : init === 'uniform' ? 0.5 : Math.sqrt(2 / this.inSize)
    for (let i = 0; i < this.weights.length; i++) {
      this.weights[i] = init === 'uniform' ? (rng() * 2 - 1) * s : randn(rng) * s
    }
    this.biases.fill(0)
    this.init0 = Float32Array.from(this.weights)
  }

  forward(x: Float32Array): Float32Array {
    this.x = x
    const { inSize: n, outSize: m, weights: W, biases: B, z, y } = this
    for (let o = 0; o < m; o++) {
      let s = B[o]
      const base = o * n
      for (let i = 0; i < n; i++) s += W[base + i] * x[i]
      z[o] = s
    }
    actF(this.activation, z, y)
    return y
  }

  backward(dy: Float32Array): Float32Array {
    const { inSize: n, outSize: m, weights: W, x, dz, dx, gW, gB } = this
    actB(this.activation, this.z, this.y, dy, dz)
    dx.fill(0)
    for (let o = 0; o < m; o++) {
      const g = dz[o], base = o * n
      gB[o] += g
      for (let i = 0; i < n; i++) {
        gW[base + i] += g * x[i]
        dx[i] += W[base + i] * g
      }
    }
    return dx
  }

  zeroGrad() { this.gW.fill(0); this.gB.fill(0) }
}

export class Net {
  layers: Layer[] = []

  constructor(public inSize: number, specs: LayerSpec[], public init: Init,
              rng: () => number = Math.random) {
    let s = inSize
    for (const sp of specs) {
      this.layers.push(new Layer(s, sp.units, sp.act, init, rng))
      s = sp.units
    }
  }

  forward(x: Float32Array): Float32Array {
    let y = x
    for (const l of this.layers) y = l.forward(y)
    return y
  }

  backward(dy: Float32Array) {
    let g = dy
    for (let i = this.layers.length - 1; i >= 0; i--) g = this.layers[i].backward(g)
  }

  zeroGrad() { for (const l of this.layers) l.zeroGrad() }

  /** Flat parameter views in a stable order: [W0, b0, W1, b1, ...]. */
  paramList(): Float32Array[] {
    const out: Float32Array[] = []
    for (const l of this.layers) { out.push(l.weights); out.push(l.biases) }
    return out
  }

  /** Gradient views in the same order as paramList(). */
  gradList(): Float32Array[] {
    const out: Float32Array[] = []
    for (const l of this.layers) { out.push(l.gW); out.push(l.gB) }
    return out
  }

  params() { return this.layers.reduce((a, l) => a + l.weights.length + l.biases.length, 0) }
}

export class Adam {
  private m: Float32Array[] = []
  private v: Float32Array[] = []
  private t = 0

  constructor(private targets: Float32Array[], public lr: number,
              private b1 = 0.9, private b2 = 0.999, private eps = 1e-8) {
    for (const p of targets) {
      this.m.push(new Float32Array(p.length))
      this.v.push(new Float32Array(p.length))
    }
  }

  step(grads: Float32Array[]) {
    this.t++
    const bc1 = 1 - Math.pow(this.b1, this.t)
    const bc2 = 1 - Math.pow(this.b2, this.t)
    for (let i = 0; i < this.targets.length; i++) {
      const p = this.targets[i], g = grads[i], m = this.m[i], v = this.v[i]
      for (let j = 0; j < p.length; j++) {
        m[j] = this.b1 * m[j] + (1 - this.b1) * g[j]
        v[j] = this.b2 * v[j] + (1 - this.b2) * g[j] * g[j]
        p[j] -= this.lr * (m[j] / bc1) / (Math.sqrt(v[j] / bc2) + this.eps)
      }
    }
  }
}

/** Rescales gradients in place so their global L2 norm is at most `max`. Returns the pre-clip norm. */
export function clipGlobalNorm(grads: Float32Array[], max: number): number {
  let sq = 0
  for (const g of grads) for (let i = 0; i < g.length; i++) sq += g[i] * g[i]
  const norm = Math.sqrt(sq)
  if (max > 0 && norm > max) {
    const scale = max / norm
    for (const g of grads) for (let i = 0; i < g.length; i++) g[i] *= scale
  }
  return norm
}
