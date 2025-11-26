import { Environment } from '../rl/Environment'
import { Population } from './Population'

export class TrainerGA {
  env: Environment
  mutationRate: number
  constructor(env: Environment, mutationRate: number) {
    this.env = env
    this.mutationRate = mutationRate
  }
  private currentAgent = 0
  private currentStep = 0
  private currentTotal = 0
  private fitnesses: number[] = []
  private maxSteps = 2000

  reset(popSize: number) {
    this.currentAgent = 0
    this.currentStep = 0
    this.currentTotal = 0
    this.fitnesses = new Array(popSize).fill(0)
    this.env.reset()
  }

  step(pop: Population, getState: () => Float32Array, stepsPerFrame: number): { done: boolean; bestScore?: number } {
    for (let k = 0; k < stepsPerFrame; k++) {
      if (this.currentAgent >= pop.nets.length) {
        // Evolution phase
        const idx = this.fitnesses.map((f, i) => ({ f, i })).sort((a, b) => b.f - a.f).map(x => x.i)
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
        const bestScore = this.fitnesses[idx[0]]
        this.reset(pop.nets.length)
        return { done: true, bestScore }
      }

      // Evaluation phase
      const net = pop.nets[this.currentAgent]
      const s = getState()
      const a = net.forward(s)
      const { reward, done } = this.env.step(a)
      this.currentTotal += reward
      this.currentStep++

      if (done || this.currentStep >= this.maxSteps) {
        this.fitnesses[this.currentAgent] = this.currentTotal
        this.currentAgent++
        this.currentStep = 0
        this.currentTotal = 0
        this.env.reset()
      }
    }
    return { done: false }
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
