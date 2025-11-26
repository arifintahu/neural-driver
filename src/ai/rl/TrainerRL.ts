import { Environment } from './Environment'
import { Agent } from './Agent'

export class TrainerRL {
  env: Environment
  agent: Agent
  constructor(env: Environment, agent: Agent) {
    this.env = env
    this.agent = agent
  }
  private episodeTotal = 0
  private episodeSteps = 0
  private maxSteps = 3000

  reset() {
    this.env.reset()
    this.episodeTotal = 0
    this.episodeSteps = 0
  }

  step(count: number, getState: () => Float32Array): { done: boolean; reward?: number } {
    for (let i = 0; i < count; i++) {
      if (this.episodeSteps >= this.maxSteps) {
        const r = this.episodeTotal
        this.reset()
        return { done: true, reward: r }
      }

      const s = getState()
      const a = this.agent.act(s)
      const { reward, done } = this.env.step(a)
      this.episodeTotal += reward
      this.episodeSteps++

      const target = a.slice()
      for (let j = 0; j < target.length; j++) target[j] = Math.max(0, target[j] - reward * 0.01)
      this.agent.net.trainOnce(s, target)

      if (done) {
        const r = this.episodeTotal
        this.reset()
        return { done: true, reward: r }
      }
    }
    return { done: false }
  }
}
