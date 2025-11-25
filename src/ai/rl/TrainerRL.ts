import { Environment } from './Environment'
import { Agent } from './Agent'

export class TrainerRL {
  env: Environment
  agent: Agent
  constructor(env: Environment, agent: Agent) {
    this.env = env
    this.agent = agent
  }
  runEpisode(getState: () => Float32Array) {
    this.env.reset()
    let total = 0
    for (let t = 0; t < 3000; t++) {
      const s = getState()
      const a = this.agent.act(s)
      const { reward, done } = this.env.step(a)
      total += reward
      if (done) break
      const target = a.slice()
      for (let i = 0; i < target.length; i++) target[i] = Math.max(0, target[i] - reward * 0.01)
      this.agent.net.trainOnce(s, target)
    }
    return total
  }
}
