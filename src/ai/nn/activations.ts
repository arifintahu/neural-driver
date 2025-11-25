export type Activation = 'relu' | 'tanh' | 'sigmoid' | 'linear'

export function actForward(a: Activation, x: Float32Array): Float32Array {
  const y = new Float32Array(x.length)
  for (let i = 0; i < x.length; i++) {
    const v = x[i]
    if (a === 'relu') y[i] = v > 0 ? v : 0
    else if (a === 'tanh') y[i] = Math.tanh(v)
    else if (a === 'sigmoid') y[i] = 1 / (1 + Math.exp(-v))
    else y[i] = v
  }
  return y
}

export function actBackward(a: Activation, x: Float32Array, dy: Float32Array): Float32Array {
  const dx = new Float32Array(x.length)
  for (let i = 0; i < x.length; i++) {
    const v = x[i]
    if (a === 'relu') dx[i] = v > 0 ? dy[i] : 0
    else if (a === 'tanh') dx[i] = (1 - Math.tanh(v) ** 2) * dy[i]
    else if (a === 'sigmoid') {
      const s = 1 / (1 + Math.exp(-v))
      dx[i] = s * (1 - s) * dy[i]
    } else dx[i] = dy[i]
  }
  return dx
}
