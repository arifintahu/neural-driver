import { EngineConfig } from '../../nd/engine'
import { Act, Init, LayerSpec } from '../../core/net'

export type Layout = 'a' | 'b' | 'c'
export type Tab = 'net' | 'train' | 'sensors' | 'world'
export type Scenario = 'timeTrial' | 'obstacles'

export type NDState = {
  layout: Layout
  tab: Tab
  running: boolean
  learning: boolean
  simSpeed: number
  /** Index into the snapshot list, or -1 to follow the live network. */
  scrub: number
  railOpen: boolean

  lr: number
  gamma: number
  lam: number
  clip: number
  valueCoef: number
  entCoef: number
  rolloutSteps: number
  epochs: number
  minibatch: number

  init: Init
  arch: LayerSpec[]

  beams: number
  fov: number
  range: number
  ultraRange: number
  ultraWidth: number
  camW: number
  camH: number
  showLidar: boolean
  showUltra: boolean
  showCam: boolean
  showTrails: boolean

  scenario: Scenario
  trackName: string
  obstacleDensity: number
  obstacleSeed: number
  presetName: string
  presets: Preset[]
}

export type PresetCfg = Pick<NDState,
  'lr' | 'gamma' | 'lam' | 'clip' | 'valueCoef' | 'entCoef' | 'rolloutSteps' | 'epochs' |
  'minibatch' | 'init' | 'arch' | 'beams' | 'fov' | 'range' | 'trackName' | 'scenario' |
  'obstacleDensity' | 'obstacleSeed'>
export type Preset = { name: string; cfg: PresetCfg }

export const initialState: NDState = {
  layout: 'a', tab: 'net', running: true, learning: true, simSpeed: 4, scrub: -1, railOpen: false,
  lr: 3e-4, gamma: 0.99, lam: 0.95, clip: 0.2, valueCoef: 0.5, entCoef: 0.01,
  rolloutSteps: 256, epochs: 4, minibatch: 256,
  init: 'he',
  arch: [{ units: 24, act: 'tanh' }, { units: 16, act: 'tanh' }],
  beams: 16, fov: 3.4, range: 620, ultraRange: 230, ultraWidth: 0.26, camW: 340, camH: 218,
  showLidar: true, showUltra: false, showCam: false, showTrails: true,
  scenario: 'obstacles', trackName: 'Winding', obstacleDensity: 0.06, obstacleSeed: 1,
  presetName: '', presets: []
}

export function engineCfg(s: NDState): EngineConfig {
  return {
    arch: s.arch, init: s.init,
    beams: s.beams, fov: s.fov, range: s.range,
    trackName: s.trackName,
    obstacleDensity: s.scenario === 'timeTrial' ? 0 : s.obstacleDensity,
    obstacleSeed: s.obstacleSeed,
    lr: s.lr, gamma: s.gamma, lam: s.lam, clip: s.clip,
    valueCoef: s.valueCoef, entCoef: s.entCoef,
    rolloutSteps: s.rolloutSteps, epochs: s.epochs, minibatch: s.minibatch,
    showTrails: s.showTrails, learning: s.learning
  }
}

export function presetCfg(s: NDState): PresetCfg {
  return {
    lr: s.lr, gamma: s.gamma, lam: s.lam, clip: s.clip, valueCoef: s.valueCoef, entCoef: s.entCoef,
    rolloutSteps: s.rolloutSteps, epochs: s.epochs, minibatch: s.minibatch,
    init: s.init, arch: s.arch, beams: s.beams, fov: s.fov, range: s.range,
    trackName: s.trackName, scenario: s.scenario,
    obstacleDensity: s.obstacleDensity, obstacleSeed: s.obstacleSeed
  }
}

const PRESET_KEY = 'nd-presets'

export function loadPresets(): Preset[] {
  try {
    const raw = JSON.parse(localStorage.getItem(PRESET_KEY) || '[]')
    return Array.isArray(raw) ? raw : []
  } catch { return [] }
}

export function storePresets(p: Preset[]) {
  try { localStorage.setItem(PRESET_KEY, JSON.stringify(p)) } catch { /* private mode / quota */ }
}

export const ACT_OPTIONS: Act[] = ['relu', 'tanh', 'sigmoid', 'linear']

export function downloadJSON(name: string, obj: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}
