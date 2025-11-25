import { Activation, actForward, actBackward } from './activations'

export class DenseLayer {
  inSize: number
  outSize: number
  activation: Activation
  weights: Float32Array
  biases: Float32Array
  x: Float32Array | null = null
  z: Float32Array | null = null
  y: Float32Array | null = null

  constructor(inSize: number, outSize: number, activation: Activation = 'relu') {
    this.inSize = inSize
    this.outSize = outSize
    this.activation = activation
    this.weights = new Float32Array(inSize * outSize)
    this.biases = new Float32Array(outSize)
    const scale = Math.sqrt(2 / inSize)
    for (let i = 0; i < this.weights.length; i++) this.weights[i] = (Math.random() * 2 - 1) * scale
  }

  forward(x: Float32Array): Float32Array {
    this.x = x
    const z = new Float32Array(this.outSize)
    for (let o = 0; o < this.outSize; o++) {
      let s = this.biases[o]
      for (let i = 0; i < this.inSize; i++) s += this.weights[o * this.inSize + i] * x[i]
      z[o] = s
    }
    this.z = z
    const y = actForward(this.activation, z)
    this.y = y
    return y
  }

  backward(dy: Float32Array): { dx: Float32Array; dW: Float32Array; dB: Float32Array } {
    const z = this.z as Float32Array
    const x = this.x as Float32Array
    const dz = actBackward(this.activation, z, dy)
    const dW = new Float32Array(this.weights.length)
    const dB = new Float32Array(this.outSize)
    const dx = new Float32Array(this.inSize)
    for (let o = 0; o < this.outSize; o++) {
      const g = dz[o]
      dB[o] = g
      for (let i = 0; i < this.inSize; i++) {
        dW[o * this.inSize + i] = g * x[i]
        dx[i] += this.weights[o * this.inSize + i] * g
      }
    }
    return { dx, dW, dB }
  }

  applyGrad(dW: Float32Array, dB: Float32Array, lr: number) {
    for (let i = 0; i < this.weights.length; i++) this.weights[i] -= lr * dW[i]
    for (let i = 0; i < this.biases.length; i++) this.biases[i] -= lr * dB[i]
  }
}
