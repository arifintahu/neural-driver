import { DenseLayer } from './Layer'

export type LayerSpec = { type: 'dense'; out: number; activation: 'relu' | 'tanh' | 'sigmoid' | 'linear' }

export class Network {
  inputSize: number
  layers: DenseLayer[]
  lr = 0.001

  constructor(inputSize: number, specs: LayerSpec[]) {
    this.inputSize = inputSize
    this.layers = []
    let inSize = inputSize
    for (const s of specs) {
      if (s.type === 'dense') {
        const l = new DenseLayer(inSize, s.out, s.activation)
        this.layers.push(l)
        inSize = s.out
      }
    }
  }

  forward(x: Float32Array): Float32Array {
    let y = x
    for (const l of this.layers) y = l.forward(y)
    return y
  }

  trainOnce(x: Float32Array, target: Float32Array) {
    const y = this.forward(x)
    const dy = new Float32Array(y.length)
    for (let i = 0; i < y.length; i++) dy[i] = y[i] - target[i]
    let grad: Float32Array = dy
    const gradsW: Float32Array[] = []
    const gradsB: Float32Array[] = []
    for (let i = this.layers.length - 1; i >= 0; i--) {
      const g = this.layers[i].backward(grad)
      gradsW.push(g.dW)
      gradsB.push(g.dB)
      grad = g.dx
    }
    for (let i = 0; i < this.layers.length; i++) {
      const li = this.layers.length - 1 - i
      this.layers[li].applyGrad(gradsW[i], gradsB[i], this.lr)
    }
  }

  serialize() {
    return JSON.stringify({ inputSize: this.inputSize, lr: this.lr, layers: this.layers.map(l => ({ in: l.inSize, out: l.outSize, activation: l.activation, weights: Array.from(l.weights), biases: Array.from(l.biases) })) })
  }

  static deserialize(json: string): Network {
    const o = JSON.parse(json)
    const net = new Network(o.inputSize, o.layers.map((x: any) => ({ type: 'dense', out: x.out, activation: x.activation })))
    for (let i = 0; i < net.layers.length; i++) {
      net.layers[i].weights = new Float32Array(o.layers[i].weights)
      net.layers[i].biases = new Float32Array(o.layers[i].biases)
    }
    net.lr = o.lr
    return net
  }
}
