import { Network } from '../nn/Network'

export class Population {
  nets: Network[]
  constructor(template: Network, size: number) {
    this.nets = []
    for (let i = 0; i < size; i++) {
      const n = Network.deserialize(template.serialize())
      this.nets.push(n)
    }
  }
}
