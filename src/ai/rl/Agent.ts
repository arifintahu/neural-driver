import { Network } from '../nn/Network'
import { World } from '../../sim/World'

export class Agent {
  net: Network
  constructor(net: Network) {
    this.net = net
  }
  act(state: Float32Array): Float32Array {
    const out = this.net.forward(state)
    return out
  }
}
