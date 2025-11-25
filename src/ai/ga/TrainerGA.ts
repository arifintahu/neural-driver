import { Environment } from '../rl/Environment'
import { Population } from './Population'

export class TrainerGA {
  env: Environment
  mutationRate: number
  constructor(env: Environment, mutationRate: number) {
    this.env = env
    this.mutationRate = mutationRate
  }
  evaluate(net: any, getState: () => Float32Array) {
    this.env.reset()
    let total = 0
    for (let t = 0; t < 2000; t++) {
      const s = getState()
      const a = net.forward(s)
      const { reward, done } = this.env.step(a)
      total += reward
      if (done) break
    }
    return total
  }
  evolve(pop: Population, getState: () => Float32Array) {
    const fitness = pop.nets.map(n => this.evaluate(n, getState))
    const idx = fitness.map((f, i) => ({ f, i })).sort((a, b) => b.f - a.f).map(x => x.i)
    const survivors = idx.slice(0, Math.max(2, Math.floor(pop.nets.length / 4)))
    const next: any[] = survivors.map(i => pop.nets[i])
    while (next.length < pop.nets.length) {
      const a = next[Math.floor(Math.random() * survivors.length)]
      const b = next[Math.floor(Math.random() * survivors.length)]
      const child = this.crossover(a, b)
      this.mutate(child)
      next.push(child)
    }
    pop.nets = next as any
    return { best: pop.nets[0], bestScore: fitness[idx[0]] }
  }
  crossover(a: any, b: any) {
    const json = a.serialize()
    const child = (b.constructor as any).deserialize(json)
    for (let li = 0; li < child.layers.length; li++) {
      const wa = a.layers[li].weights, wb = b.layers[li].weights
      const ba = a.layers[li].biases, bb = b.layers[li].biases
      for (let i = 0; i < wa.length; i++) child.layers[li].weights[i] = Math.random() < 0.5 ? wa[i] : wb[i]
      for (let i = 0; i < ba.length; i++) child.layers[li].biases[i] = Math.random() < 0.5 ? ba[i] : bb[i]
    }
    return child
  }
  mutate(n: any) {
    for (let li = 0; li < n.layers.length; li++) {
      const w = n.layers[li].weights
      const b = n.layers[li].biases
      for (let i = 0; i < w.length; i++) if (Math.random() < this.mutationRate) w[i] += (Math.random() * 2 - 1) * 0.05
      for (let i = 0; i < b.length; i++) if (Math.random() < this.mutationRate) b[i] += (Math.random() * 2 - 1) * 0.05
    }
  }
}
