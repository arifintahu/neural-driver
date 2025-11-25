import { Simulation } from '../sim/Simulation'
import { NNEditor } from './NNEditor'
import { Environment } from '../ai/rl/Environment'
import { Agent } from '../ai/rl/Agent'
import { TrainerRL } from '../ai/rl/TrainerRL'
import { Population } from '../ai/ga/Population'
import { TrainerGA } from '../ai/ga/TrainerGA'
import { downloadModel, uploadModel } from '../io/modelIO'

export class TrainingControls {
  sim: Simulation
  editor: NNEditor
  algoEl: HTMLSelectElement
  trainBtn: HTMLButtonElement
  stopBtn: HTMLButtonElement
  lrEl: HTMLInputElement
  running = false
  constructor(sim: Simulation, editor: NNEditor) {
    this.sim = sim
    this.editor = editor
    this.algoEl = document.getElementById('algoSelect') as HTMLSelectElement
    this.trainBtn = document.getElementById('btnTrain') as HTMLButtonElement
    this.stopBtn = document.getElementById('btnStopTrain') as HTMLButtonElement
    this.lrEl = document.getElementById('lrInput') as HTMLInputElement
    this.trainBtn.onclick = () => this.start()
    this.stopBtn.onclick = () => this.stop()
    const btnExport = document.getElementById('btnExportModel') as HTMLButtonElement
    const fileImport = document.getElementById('fileImportModel') as HTMLInputElement
    btnExport.onclick = () => { if (this.editor.net) downloadModel(this.editor.net) }
    fileImport.onchange = async () => {
      const f = fileImport.files && fileImport.files[0]
      if (!f) return
      const net = await uploadModel(f)
      this.editor.net = net
    }
  }
  start() {
    if (this.running) return
    const state = this.sim.getStateVector()
    const inputSize = state.length
    const net = this.editor.build(inputSize)
    if (!net) return
    net.lr = parseFloat(this.lrEl.value)
    const env = new Environment(this.sim.getWorld())
    this.running = true
    if (this.algoEl.value === 'ga') {
      const popSize = parseInt((document.getElementById('popInput') as HTMLInputElement).value, 10) || 20
      const mut = parseFloat((document.getElementById('mutInput') as HTMLInputElement).value) || 0.1
      const pop = new Population(net, popSize)
      const ga = new TrainerGA(env, mut)
      const loop = async () => {
        if (!this.running) return
        const res = ga.evolve(pop, () => this.sim.getStateVector())
        const mReward = document.getElementById('mReward')
        if (mReward) mReward.textContent = `Reward: ${res.bestScore.toFixed(2)}`
        requestAnimationFrame(loop)
      }
      loop()
    } else {
      const agent = new Agent(net)
      const trainer = new TrainerRL(env, agent)
      const loop = async () => {
        if (!this.running) return
        const r = trainer.runEpisode(() => this.sim.getStateVector())
        const mReward = document.getElementById('mReward')
        if (mReward) mReward.textContent = `Reward: ${r.toFixed(2)}`
        requestAnimationFrame(loop)
      }
      loop()
    }
  }
  stop() { this.running = false }
}
