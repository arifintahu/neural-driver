// Left rail: network shape, training hyper-parameters, sensors and world config.
import React, { useEffect, useRef, useState } from 'react'
import { CARS, Engine } from '../../nd/engine'
import { Act, Init } from '../../core/net'
import { ACT_OPTIONS, NDState, Preset, Scenario, Tab } from './state'
import { chip, GLASS_BORDER, Hint, Label, MONO, Row, SegButton, Slider } from './ui'

const TABS: [Tab, string][] = [['net', 'Network'], ['train', 'Training'], ['sensors', 'Sensors'], ['world', 'World']]

const INIT_HINTS: Record<Init, string> = {
  he: 'Scaled for ReLU-style layers — variance 2/fan-in.',
  xavier: 'Balanced for tanh and sigmoid — variance 1/fan-in.',
  uniform: 'Flat ±0.5. Deliberately naive; watch the gradients suffer.'
}

const SCENARIOS: [Scenario, string, string][] = [
  ['timeTrial', 'Clean track', 'No obstacles — the baseline driving task'],
  ['obstacles', 'Obstacle course', 'Cones on the racing line the policy must avoid']
]

const ghostBtn: React.CSSProperties = {
  borderRadius: 9, border: '1px solid rgba(148,163,184,0.18)', background: 'rgba(148,163,184,0.06)',
  color: '#cbd5e1', fontFamily: 'inherit', fontWeight: 600, cursor: 'pointer'
}

const fieldStyle: React.CSSProperties = {
  height: 26, borderRadius: 7, border: '1px solid rgba(148,163,184,0.2)',
  background: 'rgba(2,6,23,0.6)', color: '#e2e8f0', fontFamily: MONO, fontSize: 11
}

export type RailProps = {
  s: NDState
  eng: Engine
  tracks: string[]
  patch: (p: Partial<NDState>) => void
  applyNet: (p: Partial<NDState>) => void
  selectTrack: (name: string) => void
  importModel: (file: File) => void
  exportModel: () => void
  exportTrack: () => void
  setObstacles: (density: number, seed: number) => void
  selectScenario: (scenario: Scenario) => void
  savePreset: () => void
  loadPreset: (p: Preset) => void
  deletePreset: (name: string) => void
  floating: boolean
}

export function ConfigRail(props: RailProps) {
  const { s, patch, floating } = props
  return (
    <div style={{
      width: floating ? 300 : 292, flexShrink: 0,
      display: floating && !s.railOpen ? 'none' : 'flex', flexDirection: 'column', gap: 8,
      background: 'rgba(15,23,42,0.92)', border: '1px solid rgba(148,163,184,0.14)', borderRadius: 14,
      padding: 8, overflow: 'hidden',
      position: floating ? 'absolute' : 'relative',
      inset: floating ? '10px auto 10px 10px' : 'auto',
      zIndex: floating ? 60 : 1,
      boxShadow: floating ? '0 26px 70px rgba(0,0,0,0.65)' : 'none',
      backdropFilter: 'blur(14px)'
    }}>
      <div style={{ display: 'flex', gap: 2, padding: 3, background: 'rgba(2,6,23,0.55)', borderRadius: 9, flexShrink: 0 }}>
        {TABS.map(([k, label]) => (
          <button
            key={k}
            onClick={() => patch({ tab: k })}
            style={{
              flex: 1, height: 27, borderRadius: 7, border: 'none',
              background: s.tab === k ? 'rgba(56,189,248,0.16)' : 'transparent',
              color: s.tab === k ? '#7dd3fc' : '#64748b',
              fontFamily: 'inherit', fontSize: 11, fontWeight: 600, cursor: 'pointer'
            }}
          >{label}</button>
        ))}
      </div>

      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '2px 4px 8px 2px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {s.tab === 'net' && <NetTab {...props} />}
        {s.tab === 'train' && <TrainTab {...props} />}
        {s.tab === 'sensors' && <SensorsTab {...props} />}
        {s.tab === 'world' && <WorldTab {...props} />}
      </div>

      {floating && (
        <button
          onClick={() => patch({ railOpen: false })}
          style={{ ...ghostBtn, height: 28, fontSize: 11.5, flexShrink: 0 }}
        >Close</button>
      )}
    </div>
  )
}

function NetTab({ s, eng, applyNet, importModel, exportModel }: RailProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div>
        <Row style={{ marginBottom: 2 }}>
          <Label>Network shape</Label>
          <div style={{ fontFamily: MONO, fontSize: 10.5, color: '#475569' }}>{eng.policy.params()} params</div>
        </Row>
        <Hint style={{ fontSize: 11, marginBottom: 8 }}>
          Sensor readings go in, steer and pedal come out. Add or resize hidden layers to change capacity.
        </Hint>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 9,
            background: 'rgba(56,189,248,0.07)', border: '1px solid rgba(56,189,248,0.18)'
          }}>
            <div style={{ flex: 1, fontSize: 11.5, fontWeight: 600, color: '#7dd3fc' }}>Input · sensors</div>
            <div style={{ fontFamily: MONO, fontSize: 11, color: '#38bdf8' }}>{eng.inputSize()}</div>
          </div>

          {s.arch.map((l, i) => (
            <div key={i} style={{
              display: 'flex', alignItems: 'center', gap: 5, padding: '6px 6px 6px 9px', borderRadius: 9,
              background: 'rgba(148,163,184,0.06)', border: '1px solid rgba(148,163,184,0.13)'
            }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#cbd5e1', width: 44, flexShrink: 0, lineHeight: 1.15 }}>
                Hidden {i + 1}
              </div>
              <input
                type="number" min={2} max={64} value={l.units}
                aria-label={`Hidden layer ${i + 1} units`}
                onChange={e => {
                  const v = Math.max(2, Math.min(64, parseInt(e.target.value, 10) || 2))
                  applyNet({ arch: s.arch.map((x, j) => j === i ? { ...x, units: v } : x) })
                }}
                style={{ ...fieldStyle, width: 42, flexShrink: 0, padding: '0 5px' }}
              />
              <select
                value={l.act}
                aria-label={`Hidden layer ${i + 1} activation`}
                onChange={e => applyNet({ arch: s.arch.map((x, j) => j === i ? { ...x, act: e.target.value as Act } : x) })}
                style={{ ...fieldStyle, flex: 1, minWidth: 0, padding: '0 2px', fontSize: 10.5, cursor: 'pointer' }}
              >
                {ACT_OPTIONS.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
              <button
                onClick={() => { if (s.arch.length > 1) applyNet({ arch: s.arch.filter((_, j) => j !== i) }) }}
                aria-label={`Remove hidden layer ${i + 1}`}
                style={{
                  width: 24, height: 24, borderRadius: 7, border: '1px solid rgba(148,163,184,0.16)',
                  background: 'transparent', color: '#64748b', fontFamily: 'inherit', fontSize: 13, lineHeight: 1, cursor: 'pointer'
                }}
              >×</button>
            </div>
          ))}

          <div style={{
            display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 9,
            background: 'rgba(45,212,191,0.07)', border: '1px solid rgba(45,212,191,0.18)'
          }}>
            <div style={{ flex: 1, fontSize: 11.5, fontWeight: 600, color: '#5eead4' }}>Output · steer / pedal</div>
            <div style={{ fontFamily: MONO, fontSize: 11, color: '#2dd4bf' }}>2</div>
          </div>

          <button
            onClick={() => { if (s.arch.length < 5) applyNet({ arch: [...s.arch, { units: 12, act: 'tanh' }] }) }}
            style={{
              height: 30, borderRadius: 9, border: '1px dashed rgba(148,163,184,0.28)', background: 'transparent',
              color: '#94a3b8', fontFamily: 'inherit', fontSize: 11.5, fontWeight: 600, cursor: 'pointer', marginTop: 2
            }}
          >+ Add hidden layer</button>
        </div>
      </div>

      <div>
        <Label style={{ marginBottom: 6 }}>Weight initialisation</Label>
        <div style={{ display: 'flex', gap: 4 }}>
          {(['he', 'xavier', 'uniform'] as Init[]).map(k => (
            <SegButton
              key={k}
              label={k === 'he' ? 'He' : k === 'xavier' ? 'Xavier' : 'Uniform'}
              on={s.init === k}
              onClick={() => applyNet({ init: k })}
              style={{ flex: 1, height: 28, fontSize: 10.5, fontWeight: 500, padding: 0 }}
            />
          ))}
        </div>
        <Hint style={{ marginTop: 6 }}>{INIT_HINTS[s.init]}</Hint>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <button onClick={exportModel} style={{ ...ghostBtn, height: 30, fontSize: 11.5 }}>Export model</button>
        <FileButton label="Import model" onFile={importModel} height={30} />
      </div>
    </div>
  )
}

function TrainTab({ s, eng, patch }: RailProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div>
        <Label style={{ marginBottom: 2 }}>Learning rate</Label>
        <Hint style={{ fontSize: 11, marginBottom: 8 }}>Adam step size for both the policy and the value network.</Hint>
        <Slider label="Learning rate" value={s.lr.toExponential(1)} raw={s.lr} min={5e-5} max={1e-3} step={5e-5}
          onChange={v => patch({ lr: v })} />
      </div>

      <div>
        <Label style={{ marginBottom: 8 }}>PPO objective</Label>
        <Slider label="Clip ε" value={s.clip.toFixed(2)} raw={s.clip} min={0.05} max={0.4} step={0.01}
          hint="How far one update may move the policy before the gradient is cut off." onChange={v => patch({ clip: v })} />
        <Slider label="Entropy coef" value={s.entCoef.toFixed(3)} raw={s.entCoef} min={0} max={0.05} step={0.001}
          hint="Higher keeps exploration alive for longer." onChange={v => patch({ entCoef: v })} />
        <Slider label="Value coef" value={s.valueCoef.toFixed(2)} raw={s.valueCoef} min={0.1} max={1} step={0.05}
          hint="Weight of the critic's error against the policy's." onChange={v => patch({ valueCoef: v })} />
      </div>

      <div>
        <Label style={{ marginBottom: 8 }}>Credit assignment</Label>
        <Slider label="Discount γ" value={s.gamma.toFixed(3)} raw={s.gamma} min={0.9} max={0.999} step={0.001}
          hint="How far ahead a reward still counts." onChange={v => patch({ gamma: v })} />
        <Slider label="GAE λ" value={s.lam.toFixed(2)} raw={s.lam} min={0.8} max={1} step={0.01}
          hint="Trades advantage bias against variance." onChange={v => patch({ lam: v })} />
      </div>

      <div>
        <Label style={{ marginBottom: 8 }}>Rollout</Label>
        <Slider label="Steps per car" value={String(s.rolloutSteps)} raw={s.rolloutSteps} min={64} max={512} step={64}
          hint={`Total batch = ${s.rolloutSteps} × ${CARS} cars.`} onChange={v => patch({ rolloutSteps: v })} />
        <Slider label="Passes per rollout" value={String(s.epochs)} raw={s.epochs} min={1} max={10} step={1}
          hint="Optimiser passes over the same experience." onChange={v => patch({ epochs: v })} />
        <Slider label="Minibatch" value={String(s.minibatch)} raw={s.minibatch} min={64} max={512} step={64}
          onChange={v => patch({ minibatch: v })} />
      </div>

      <div>
        <Label style={{ marginBottom: 6 }}>Exploration σ</Label>
        <Hint style={{ fontSize: 10, marginBottom: 6 }}>
          Learned per action. It starts near 0.6 and shrinks as the policy commits.
        </Hint>
        {['Steer', 'Pedal'].map((n, i) => (
          <div key={n} style={{ marginBottom: 8 }}>
            <Row style={{ marginBottom: 3 }}>
              <span style={{ fontSize: 11, color: '#cbd5e1' }}>{n}</span>
              <span style={{ fontFamily: MONO, fontSize: 11, color: '#fbbf24' }}>
                {eng.live.sigma[i].toFixed(3)}
              </span>
            </Row>
            <div style={{ height: 5, borderRadius: 3, background: 'rgba(2,6,23,0.6)', overflow: 'hidden' }}>
              <div style={{
                height: '100%', width: `${(eng.live.sigma[i] / 1.0 * 100).toFixed(0)}%`,
                background: 'linear-gradient(90deg,#fbbf24,#f59e0b)'
              }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function SensorsTab({ s, patch, applyNet }: RailProps) {
  const toggles: [keyof NDState, string][] = [
    ['showLidar', 'LIDAR beams'], ['showUltra', 'Ultrasonic cone'],
    ['showCam', 'Camera patch'], ['showTrails', 'Ghost trails of past episodes']
  ]
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div>
        <Label style={{ marginBottom: 2 }}>What the car can see</Label>
        <Hint style={{ fontSize: 11, marginBottom: 8 }}>
          Each LIDAR beam becomes one number in the input vector, plus speed, heading error and upcoming curvature.
        </Hint>
        <Slider label="LIDAR beams" value={String(s.beams)} raw={s.beams} min={5} max={24} step={1}
          onChange={v => applyNet({ beams: v })} />
        <Slider label="Field of view" value={(s.fov * 57.3).toFixed(0) + '°'} raw={s.fov} min={1.2} max={5} step={0.1}
          onChange={v => patch({ fov: v })} />
        <Slider label="Beam range" value={s.range + ' u'} raw={s.range} min={240} max={1100} step={20}
          onChange={v => patch({ range: v })} />
        <Slider label="Ultrasonic range" value={s.ultraRange + ' u'} raw={s.ultraRange} min={100} max={500} step={10}
          onChange={v => patch({ ultraRange: v })} />
        <Slider label="Camera patch" value={s.camW + '×' + s.camH} raw={s.camW} min={150} max={600} step={10}
          onChange={v => patch({ camW: v, camH: Math.round(v * 0.64) })} />
      </div>
      <div>
        <Label style={{ marginBottom: 8 }}>Overlays</Label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {toggles.map(([k, label]) => {
            const on = s[k] as boolean
            const c = chip(on)
            return (
              <button
                key={k}
                onClick={() => patch({ [k]: !on } as Partial<NDState>)}
                aria-pressed={on}
                style={{
                  display: 'flex', alignItems: 'center', gap: 9, height: 30, padding: '0 9px', borderRadius: 9,
                  border: `1px solid ${c.border}`, background: c.bg, fontFamily: 'inherit', fontSize: 11.5,
                  color: on ? '#e2e8f0' : '#94a3b8', cursor: 'pointer', textAlign: 'left'
                }}
              >
                <span style={{
                  width: 26, height: 15, borderRadius: 8, position: 'relative', flexShrink: 0,
                  background: on ? 'rgba(56,189,248,0.45)' : 'rgba(148,163,184,0.2)', transition: 'background 160ms'
                }}>
                  <span style={{
                    position: 'absolute', top: 2, left: on ? 13 : 2, width: 11, height: 11, borderRadius: '50%',
                    background: on ? '#38bdf8' : '#64748b', transition: 'left 160ms'
                  }} />
                </span>
                <span style={{ flex: 1 }}>{label}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function WorldTab(p: RailProps) {
  const { s, tracks, patch, selectTrack, exportTrack, setObstacles, selectScenario, savePreset, loadPreset, deletePreset } = p

  // The Density slider fires onChange continuously while dragging. regenerateObstacles() is an
  // expensive passability search, so debounce it — the displayed value still updates immediately.
  const [density, setDensity] = useState(s.obstacleDensity)
  const densityTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => { setDensity(s.obstacleDensity) }, [s.obstacleDensity])
  useEffect(() => () => { if (densityTimer.current) clearTimeout(densityTimer.current) }, [])
  const onDensityChange = (v: number) => {
    setDensity(v)
    if (densityTimer.current) clearTimeout(densityTimer.current)
    densityTimer.current = setTimeout(() => setObstacles(v, s.obstacleSeed), 150)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div>
        <Label style={{ marginBottom: 8 }}>Scenario</Label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {SCENARIOS.map(([k, label, hint]) => {
            const on = s.scenario === k
            const c = chip(on)
            return (
              <button
                key={k}
                onClick={() => selectScenario(k)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 9, padding: '8px 10px', borderRadius: 9,
                  border: `1px solid ${c.border}`, background: c.bg, cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit'
                }}
              >
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: on ? '#38bdf8' : '#334155', flexShrink: 0 }} />
                <span style={{ flex: 1 }}>
                  <span style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: on ? '#7dd3fc' : '#cbd5e1' }}>{label}</span>
                  <span style={{ display: 'block', fontSize: 10, color: '#64748b', marginTop: 1 }}>{hint}</span>
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div>
        <Label style={{ marginBottom: 8 }}>Track</Label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
          {tracks.map(name => (
            <SegButton
              key={name} label={name} on={s.trackName === name} onClick={() => selectTrack(name)}
              style={{ height: 29, fontFamily: 'inherit', fontSize: 11, fontWeight: 500, padding: 0 }}
            />
          ))}
        </div>
        <button
          onClick={exportTrack}
          style={{ ...ghostBtn, height: 29, borderRadius: 8, fontSize: 11, width: '100%', marginTop: 8 }}
        >Export track</button>
      </div>

      <div>
        <Label style={{ marginBottom: 8 }}>Obstacles</Label>
        <Slider label="Density" value={density.toFixed(3)} raw={density}
          min={0.02} max={0.2} step={0.005}
          hint="Cones are placed every round(1/density) centerline points."
          onChange={onDensityChange} />
        <button
          onClick={() => {
            // Cancel any pending debounced density write, or it would land ~150ms later and
            // silently replace the layout this click just generated.
            if (densityTimer.current) clearTimeout(densityTimer.current)
            setObstacles(s.obstacleDensity, Math.floor(Math.random() * 1e9))
          }}
          style={{ ...ghostBtn, height: 29, borderRadius: 8, fontSize: 11, width: '100%' }}
        >Regenerate obstacles</button>
        <Hint style={{ marginTop: 6 }}>
          Every layout leaves a passable gap of at least 70 units on one side.
        </Hint>
      </div>

      <div>
        <Label style={{ marginBottom: 8 }}>Presets</Label>
        <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
          <input
            value={s.presetName}
            onChange={e => patch({ presetName: e.target.value })}
            placeholder="Preset name"
            aria-label="Preset name"
            style={{
              flex: 1, height: 29, padding: '0 9px', borderRadius: 8, border: '1px solid rgba(148,163,184,0.2)',
              background: 'rgba(2,6,23,0.6)', color: '#e2e8f0', fontFamily: 'inherit', fontSize: 11.5
            }}
          />
          <button
            onClick={savePreset}
            style={{
              height: 29, padding: '0 12px', borderRadius: 8, border: 'none', background: '#38bdf8',
              color: '#05070f', fontFamily: 'inherit', fontSize: 11.5, fontWeight: 700, cursor: 'pointer'
            }}
          >Save</button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {s.presets.map(preset => (
            <div key={preset.name} style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '5px 6px 5px 10px', borderRadius: 8,
              background: 'rgba(148,163,184,0.05)', border: '1px solid rgba(148,163,184,0.1)'
            }}>
              <span style={{ flex: 1, fontFamily: MONO, fontSize: 10.5, color: '#cbd5e1' }}>{preset.name}</span>
              <button
                onClick={() => loadPreset(preset)}
                style={{
                  height: 22, padding: '0 8px', borderRadius: 6, border: '1px solid rgba(56,189,248,0.35)',
                  background: 'transparent', color: '#38bdf8', fontFamily: 'inherit', fontSize: 10.5, fontWeight: 600, cursor: 'pointer'
                }}
              >Load</button>
              <button
                onClick={() => deletePreset(preset.name)}
                aria-label={`Delete preset ${preset.name}`}
                style={{
                  width: 22, height: 22, borderRadius: 6, border: '1px solid rgba(148,163,184,0.16)',
                  background: 'transparent', color: '#64748b', fontSize: 12, lineHeight: 1, cursor: 'pointer'
                }}
              >×</button>
            </div>
          ))}
        </div>
        {!s.presets.length && (
          <div style={{ fontSize: 10.5, color: '#475569', marginTop: 6 }}>
            No saved presets yet — tune the sliders, name it, hit Save.
          </div>
        )}
      </div>
    </div>
  )
}

function FileButton({ label, onFile, height }: { label: string; onFile: (f: File) => void; height: number }) {
  return (
    <label style={{
      height, borderRadius: height > 29 ? 9 : 8, border: GLASS_BORDER, background: 'rgba(148,163,184,0.06)',
      color: '#cbd5e1', fontSize: height > 29 ? 11.5 : 11, fontWeight: 600, cursor: 'pointer',
      display: 'flex', alignItems: 'center', justifyContent: 'center'
    }}>
      {label}
      <input
        type="file" accept="application/json" style={{ display: 'none' }}
        onChange={e => {
          const f = e.target.files?.[0]
          if (f) onFile(f)
          e.target.value = ''
        }}
      />
    </label>
  )
}
