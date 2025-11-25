import { Simulation } from './sim/Simulation.js'
import { TimeTrialScenario } from './scenarios/timeTrial.js'
import { ObstaclesScenario } from './scenarios/obstacles.js'
import { MultiCarScenario } from './scenarios/multiCar.js'
import { NNEditor } from './ui/NNEditor.js'
import { TrainingControls } from './ui/TrainingControls.js'

const canvas = document.getElementById('simCanvas') as HTMLCanvasElement
const btnStart = document.getElementById('btnStart') as HTMLButtonElement
const btnPause = document.getElementById('btnPause') as HTMLButtonElement
const btnReset = document.getElementById('btnReset') as HTMLButtonElement
const scenarioSelect = document.getElementById('scenarioSelect') as HTMLSelectElement
const btnApplyScenario = document.getElementById('btnApplyScenario') as HTMLButtonElement
const nnEditorEl = document.getElementById('nnEditor') as HTMLElement

const sim = new Simulation(canvas)
sim.setScenario(new TimeTrialScenario())

const nnEditor = new NNEditor(nnEditorEl)
new TrainingControls(sim, nnEditor)

btnStart.onclick = () => sim.start()
btnPause.onclick = () => sim.pause()
btnReset.onclick = () => sim.reset()
btnApplyScenario.onclick = () => {
  const v = scenarioSelect.value
  if (v === 'timeTrial') sim.setScenario(new TimeTrialScenario())
  if (v === 'obstacles') sim.setScenario(new ObstaclesScenario())
  if (v === 'multiCar') sim.setScenario(new MultiCarScenario())
}

sim.start()
