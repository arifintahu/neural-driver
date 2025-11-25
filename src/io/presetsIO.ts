import { LayerSpec } from '../ai/nn/Network'

export type Preset = {
  nnSpecs: LayerSpec[]
  train: { algo: string; lr: number; pop: number; mut: number }
  sensors: { beams: number; fov: number; range: number; ultraRange: number; ultraWidth: number; camW: number; camH: number; camDS: number }
  scenario: { trackWidth: number; points: number; rxScale: number; ryScale: number; obstacleDensity: number }
}

export function readCurrentPreset(): Preset {
  const nnSpecs = JSON.parse(localStorage.getItem('nn-specs') || '[]')
  const train = JSON.parse(localStorage.getItem('train-cfg') || '{}')
  const sensors = JSON.parse(localStorage.getItem('sensors-cfg') || '{}')
  const scenario = JSON.parse(localStorage.getItem('scenario-cfg') || '{}')
  return { nnSpecs, train, sensors, scenario }
}

export function applyPreset(p: Preset) {
  localStorage.setItem('nn-specs', JSON.stringify(p.nnSpecs || []))
  localStorage.setItem('train-cfg', JSON.stringify(p.train || {}))
  localStorage.setItem('sensors-cfg', JSON.stringify(p.sensors || {}))
  localStorage.setItem('scenario-cfg', JSON.stringify(p.scenario || {}))
}

export function savePreset(name: string) {
  const p = readCurrentPreset()
  localStorage.setItem(`preset:${name}`, JSON.stringify(p))
}

export function listPresets(): string[] {
  const keys = Object.keys(localStorage)
  return keys.filter(k => k.startsWith('preset:')).map(k => k.slice('preset:'.length))
}

export function loadPreset(name: string): Preset | null {
  const s = localStorage.getItem(`preset:${name}`)
  if (!s) return null
  return JSON.parse(s)
}

export function exportPreset(name: string) {
  const p = loadPreset(name)
  if (!p) return
  const blob = new Blob([JSON.stringify(p)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${name}.json`
  a.click()
  URL.revokeObjectURL(url)
}

export async function importPreset(file: File, name?: string) {
  const text = await file.text()
  const p = JSON.parse(text)
  localStorage.setItem(`preset:${name || 'imported'}`, JSON.stringify(p))
  applyPreset(p)
}
