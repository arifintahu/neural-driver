// Neural Driver — parallel PPO rollouts across eight cars, with chunked policy/value
// updates once each rollout buffer fills.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CARS, Engine } from '../../nd/engine'
import { LayerSpec } from '../../core/net'
import { TRACKS } from '../../nd/track'
import { drawAct, drawHist, drawNet, drawReturn, drawTrack, Overlays } from '../../nd/draw'
import { ConfigRail } from './ConfigRail'
import {
  downloadJSON, engineCfg, initialState, Layout, loadPresets, NDState, Preset, presetCfg, Scenario, storePresets
} from './state'
import {
  ActBar, ActionSpread, GLASS_BG, GLASS_BORDER, GradientRows, GradRow, Hint, InBar, InputVector, Label, MONO,
  NetLegend, PANEL_BORDER, Panel, Row, SegButton, Stat, StatTile
} from './ui'

type CanvasKey = 'track' | 'net' | 'loss' | 'hist' | 'act'
const TRACK_NAMES = Object.keys(TRACKS)
const SPEEDS = [1, 2, 4, 8, 16]
const LAYOUTS: [Layout, string][] = [['a', '1a'], ['b', '1b'], ['c', '1c']]

export function NeuralDriver() {
  const [s, setS] = useState<NDState>(() => ({ ...initialState, presets: loadPresets() }))
  const [, setTick] = useState(0)
  const [vp, setVp] = useState({ w: 1440, h: 900 })

  const engRef = useRef<Engine | null>(null)
  if (!engRef.current) engRef.current = new Engine(engineCfg(initialState))
  const eng = engRef.current

  const canv = useRef<Record<CanvasKey, HTMLCanvasElement | null>>({ track: null, net: null, loss: null, hist: null, act: null })
  // Never clear on unmount: layouts swap canvases, and a detached node is a no-op to draw into.
  const setCanvas = useMemo(() => {
    const cache: Partial<Record<CanvasKey, (n: HTMLCanvasElement | null) => void>> = {}
    return (k: CanvasKey) => (cache[k] ??= n => { if (n) canv.current[k] = n })
  }, [])

  // Latest state for the RAF loop, which is started once and never re-created.
  const sRef = useRef(s)
  sRef.current = s

  /** Patch view state. Engine-relevant fields are synced below. */
  const patch = (p: Partial<NDState>) => setS(v => ({ ...v, ...p }))

  /** Changes that alter the network's shape, so it has to be rebuilt from scratch. */
  const applyNet = (p: Partial<NDState>) => {
    const next = { ...sRef.current, ...p }
    Object.assign(eng.cfg, engineCfg(next))
    eng.rebuild()
    setS({ ...next, scrub: -1 })
  }

  const selectTrack = (name: string) => {
    const next = { ...sRef.current, trackName: name }
    Object.assign(eng.cfg, engineCfg(next))
    eng.setTrack(name)
    setS(next)
  }

  /** Toggles frozen (single greedy car) vs. learning (all CARS collecting rollouts). Written
   *  straight into eng.cfg so the car count changes on the very next frame, not next render. */
  const setLearning = (on: boolean) => {
    const next = { ...sRef.current, learning: on }
    Object.assign(eng.cfg, engineCfg(next))
    setS(next)
  }

  const setObstacles = (density: number, seed: number) => {
    const next = { ...sRef.current, obstacleDensity: density, obstacleSeed: seed }
    Object.assign(eng.cfg, engineCfg(next))
    eng.regenerateObstacles(seed)
    setS(next)
  }

  /** Cones are only regenerated on an explicit call, so switching scenarios must trigger one
   *  itself — otherwise "Clean track" would still carry over cones from Obstacle course. */
  const selectScenario = (scenario: Scenario) => {
    const next = { ...sRef.current, scenario }
    Object.assign(eng.cfg, engineCfg(next))
    eng.regenerateObstacles(next.obstacleSeed)
    setS(next)
  }

  // Non-structural config (lr, gamma, clip, fov, …) flows straight through each render.
  useLayoutEffect(() => { Object.assign(eng.cfg, engineCfg(s)) })

  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight })
    onResize()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    let raf = 0
    let lastTick = 0
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop)
      const cur = sRef.current
      if (cur.running) {
        if (eng.phase === 'update') eng.pumpUpdate(8)
        else eng.tick(cur.simSpeed)
      }
      const ov: Overlays = {
        beams: cur.beams, fov: cur.fov, range: cur.range,
        ultraRange: cur.ultraRange, ultraWidth: cur.ultraWidth, camW: cur.camW, camH: cur.camH,
        showLidar: cur.showLidar, showUltra: cur.showUltra, showCam: cur.showCam, showTrails: cur.showTrails
      }
      if (canv.current.track) drawTrack(canv.current.track, eng, ov)
      if (canv.current.net) drawNet(canv.current.net, eng, cur.scrub)
      if (canv.current.loss) drawReturn(canv.current.loss, eng, cur.scrub)
      if (canv.current.hist) drawHist(canv.current.hist, eng, cur.scrub)
      if (canv.current.act) drawAct(canv.current.act, eng)
      // Re-render the DOM readouts at ~14 Hz; the canvases already run at frame rate.
      if (ts - lastTick > 70) { lastTick = ts; setTick(t => t + 1) }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [eng])

  // ---------- io ----------
  const exportModel = () => downloadJSON('neural-driver-model.json', eng.toJSON())

  const importModel = async (file: File) => {
    try {
      const o = JSON.parse(await file.text())
      if (!Array.isArray(o.layers) || o.layers.length < 2) throw new Error('bad model file')
      const arch: LayerSpec[] = o.layers.slice(0, -1).map((l: any) => ({ units: l.out, act: l.activation }))
      const next = { ...sRef.current, arch, beams: Math.max(5, (o.inSize ?? sRef.current.beams + 3) - 3) }
      Object.assign(eng.cfg, engineCfg(next))
      eng.rebuild()
      eng.loadWeights(o.layers, o.logStd, o.valueLayers)
      setS({ ...next, scrub: -1 })
    } catch { /* keep the current model on a malformed file */ }
  }

  const exportTrack = () => {
    if (!eng.track) return
    downloadJSON('track.json', {
      name: s.trackName, centerline: eng.track.c, inner: eng.track.inner, outer: eng.track.outer
    })
  }

  const persistPresets = (list: Preset[]) => { storePresets(list); patch({ presets: list }) }

  const savePreset = () => {
    const name = (s.presetName || 'preset ' + (s.presets.length + 1)).trim()
    persistPresets([...s.presets.filter(p => p.name !== name), { name, cfg: presetCfg(s) }])
    patch({ presetName: '' })
  }

  const loadPreset = (p: Preset) => {
    const next = { ...sRef.current, ...p.cfg }
    Object.assign(eng.cfg, engineCfg(next))
    eng.setTrack(next.trackName)
    eng.rebuild()
    setS({ ...next, scrub: -1 })
  }

  // ---------- derived readouts ----------
  const snap = eng.snapAt(s.scrub)
  const snaps = eng.snaps
  const layers = eng.policy.layers

  const inputLabels: string[] = []
  for (let i = 0; i < s.beams; i++) inputLabels.push('r' + (i + 1))
  inputLabels.push('vel', 'hdg', 'crv')
  const inputBars: InBar[] = inputLabels.map((label, i) => {
    const iv = eng.live.obs
    const m = Math.min(1, Math.abs(iv ? iv[i] : 0))
    return {
      label,
      pct: (8 + m * 92).toFixed(1) + '%',
      color: i < s.beams ? `rgba(56,189,248,${0.28 + m * 0.6})` : `rgba(129,140,248,${0.28 + m * 0.6})`
    }
  })

  const actBars: ActBar[] = [
    { name: 'Steering', v: eng.live.action[0], sd: eng.live.sigma[0], color: '#38bdf8', signed: true },
    { name: 'Throttle', v: Math.max(0, eng.live.action[1]), sd: eng.live.sigma[1], color: '#2dd4bf', signed: false },
    { name: 'Brake', v: Math.max(0, -eng.live.action[1]), sd: eng.live.sigma[1], color: '#fb7185', signed: false }
  ].map(({ name, v, sd, color, signed }) => {
    const pct = (x: number) => signed ? 50 + Math.max(-1, Math.min(1, x)) * 50 : Math.max(0, Math.min(1, x)) * 100
    const p = pct(v)
    const half = signed ? sd * 50 : sd * 100
    return {
      label: name, value: v.toFixed(2), color,
      left: signed ? Math.min(50, p) + '%' : '0%',
      width: signed ? Math.abs(p - 50) + '%' : p + '%',
      sigmaLeft: Math.max(0, p - half) + '%',
      sigmaWidth: Math.min(100, half * 2) + '%'
    }
  })

  const gradMax = snap ? Math.max(1e-9, ...snap.grads) : 1
  const gradRows: GradRow[] = layers.map((l, i) => {
    const g = snap ? snap.grads[i] : 0
    const vanish = g > 0 && g < 2e-5, boom = g > 0.25
    return {
      label: `Layer ${i + 1} · ${l.inSize}→${l.outSize} ${l.activation}`,
      value: g ? g.toExponential(1) : '—',
      pct: (Math.max(0.02, g / gradMax) * 100).toFixed(1) + '%',
      color: boom ? '#fb7185' : vanish ? '#fbbf24' : '#38bdf8'
    }
  })
  const anyVanish = !!snap && snap.grads.some(g => g > 0 && g < 2e-5)
  const anyBoom = !!snap && snap.grads.some(g => g > 0.25)
  const gradFlag = anyBoom ? 'exploding' : anyVanish ? 'vanishing' : snap ? 'healthy' : 'no data yet'
  const gradFlagColor = anyBoom ? '#fb7185' : anyVanish ? '#fbbf24' : '#34d399'

  const hudStats: Stat[] = [
    { label: 'Speed', value: eng.live.speed.toFixed(0), unit: 'u/s', color: '#38bdf8' },
    { label: 'Return', value: eng.live.epReturn.toFixed(1), unit: 'this episode', color: '#34d399' },
    { label: 'Off centre', value: Math.abs(eng.live.lat).toFixed(0), unit: 'u', color: Math.abs(eng.live.lat) > 90 ? '#fb7185' : '#2dd4bf' },
    { label: 'Cones hit', value: String(eng.live.conesHit), unit: 'total', color: eng.live.conesHit ? '#fb7185' : '#e2e8f0' }
  ]

  const epochText = String(eng.update).padStart(3, '0')
  const phaseText = eng.phase === 'update' ? 'updating policy…'
    : !s.running ? 'paused'
    : s.learning ? 'collecting rollout' : 'frozen · driving'
  const phaseColor = eng.phase === 'update' ? '#fbbf24' : !s.running ? '#64748b' : s.learning ? '#34d399' : '#94a3b8'
  const bpText = eng.phase === 'update' ? 'gradients flowing back'
    : s.scrub >= 0 ? 'replaying update ' + s.scrub : 'live weights'
  const bpColor = eng.phase === 'update' ? '#fbbf24' : '#475569'
  const returnText = snap ? snap.meanReturn.toFixed(1) : '—'
  const valueLossText = snap ? snap.valueLoss.toFixed(4) : '—'

  // ---------- responsive ----------
  const narrow = vp.w < 1180
  const tiny = vp.w < 1040
  const railFloat = narrow || s.layout === 'c'
  const rightW = tiny ? 326 : narrow ? 348 : 392
  const cBodyH = vp.h - 192

  const trackCanvas = <canvas ref={setCanvas('track')} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }} />

  return (
    <div style={{
      height: '100vh', display: 'flex', flexDirection: 'column', overflow: 'hidden',
      background: 'radial-gradient(1200px 700px at 18% -10%, #0d1830 0%, #05070f 62%)'
    }}>
      {/* ---------- top bar ---------- */}
      <div style={{
        height: 56, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 18, padding: '0 16px',
        borderBottom: '1px solid rgba(148,163,184,0.10)', background: 'rgba(5,7,15,0.65)', backdropFilter: 'blur(12px)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          <div style={{
            width: 26, height: 26, flexShrink: 0, borderRadius: 8, background: 'linear-gradient(135deg,#38bdf8,#818cf8)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: MONO, fontSize: 12, fontWeight: 700, color: '#05070f'
          }}>ND</div>
          <div style={{ whiteSpace: 'nowrap' }}>
            <div style={{ fontSize: 13.5, fontWeight: 600, letterSpacing: '-0.01em', lineHeight: 1.1 }}>Neural Driver</div>
            <div style={{ fontSize: 10.5, color: '#64748b', lineHeight: 1.3 }}>PPO · parallel rollouts</div>
          </div>
        </div>

        <div style={{
          display: 'flex', alignItems: 'center', gap: 8, paddingLeft: 6,
          borderLeft: '1px solid rgba(148,163,184,0.12)', marginLeft: 2, flexShrink: 0, whiteSpace: 'nowrap'
        }}>
          <button
            onClick={() => patch({ running: !s.running })}
            style={{
              display: 'flex', alignItems: 'center', gap: 7, height: 32, padding: '0 14px', borderRadius: 9, border: 'none',
              background: s.running ? 'rgba(251,113,133,0.14)' : '#38bdf8', color: s.running ? '#fb7185' : '#05070f',
              fontFamily: 'inherit', fontSize: 12.5, fontWeight: 600, cursor: 'pointer'
            }}
          >
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: s.running ? '#fb7185' : '#05070f' }} />
            {s.running ? 'Pause training' : 'Start training'}
          </button>
          <button
            onClick={() => setLearning(!s.learning)}
            style={{
              display: 'flex', alignItems: 'center', gap: 7, height: 32, padding: '0 14px', borderRadius: 9,
              border: `1px solid ${s.learning ? 'rgba(52,211,153,0.5)' : 'rgba(148,163,184,0.22)'}`,
              background: s.learning ? 'rgba(52,211,153,0.12)' : 'rgba(148,163,184,0.06)',
              color: s.learning ? '#34d399' : '#94a3b8',
              fontFamily: 'inherit', fontSize: 12.5, fontWeight: 600, cursor: 'pointer'
            }}
          >
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: s.learning ? '#34d399' : '#64748b' }} />
            {s.learning ? 'Learning' : 'Frozen'}
          </button>
          <button
            onClick={() => {
              if (eng.phase === 'collect') eng.tick(s.rolloutSteps)
              eng.finishUpdate()
              patch({ running: false })
            }}
            style={topGhost}
          >Run one update</button>
          <button
            onClick={() => { eng.rebuild(); patch({ scrub: -1 }) }}
            style={topGhost}
          >Re-init weights</button>
        </div>

        {railFloat && (
          <button
            onClick={() => patch({ railOpen: !s.railOpen })}
            style={{
              height: 32, padding: '0 13px', borderRadius: 9, border: '1px solid rgba(56,189,248,0.4)',
              background: 'rgba(56,189,248,0.1)', color: '#7dd3fc', fontFamily: 'inherit', fontSize: 12.5,
              fontWeight: 600, cursor: 'pointer'
            }}
          >Configure</button>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginLeft: 'auto', flexShrink: 0, whiteSpace: 'nowrap' }}>
          {vp.w >= 1120 && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8, paddingRight: 12,
              borderRight: '1px solid rgba(148,163,184,0.12)'
            }}>
              <span style={topCaption}>Sim speed</span>
              <div style={{ display: 'flex', gap: 3 }}>
                {SPEEDS.map(v => (
                  <SegButton
                    key={v} label={'×' + v} on={s.simSpeed === v} onClick={() => patch({ simSpeed: v })}
                    style={{ height: 26, minWidth: 34, padding: '0 8px', borderRadius: 7, fontWeight: 500 }}
                  />
                ))}
              </div>
            </div>
          )}
          <span style={topCaption}>Layout</span>
          <div style={{ display: 'flex', gap: 3 }}>
            {LAYOUTS.map(([k, label]) => (
              <SegButton key={k} label={label} on={s.layout === k} onClick={() => patch({ layout: k })} />
            ))}
          </div>
        </div>
      </div>

      {/* ---------- body ---------- */}
      <div style={{ flex: 1, minHeight: 0, display: 'flex', gap: 10, padding: 10, position: 'relative' }}>
        <ConfigRail
          s={s} eng={eng} tracks={TRACK_NAMES} floating={railFloat}
          patch={patch} applyNet={applyNet} selectTrack={selectTrack}
          importModel={importModel}
          exportModel={exportModel} exportTrack={exportTrack}
          setObstacles={setObstacles} selectScenario={selectScenario}
          savePreset={savePreset} loadPreset={loadPreset}
          deletePreset={name => persistPresets(s.presets.filter(p => p.name !== name))}
        />

        {s.layout === 'a' && (
          <div style={{ flex: 1, minWidth: 0, display: 'flex', gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ flex: 1, minHeight: 0, position: 'relative', borderRadius: 14, overflow: 'hidden', border: PANEL_BORDER, background: '#070a14' }}>
                {trackCanvas}
                <div style={{ position: 'absolute', top: 12, left: 12, display: 'flex', gap: 8, pointerEvents: 'none' }}>
                  {hudStats.map(st => <StatTile key={st.label} stat={st} size="md" />)}
                </div>
                <div style={{
                  position: 'absolute', top: 12, right: 12, padding: '9px 12px', borderRadius: 11,
                  background: 'rgba(5,7,15,0.62)', border: '1px solid rgba(148,163,184,0.14)',
                  backdropFilter: 'blur(10px)', pointerEvents: 'none', textAlign: 'right'
                }}>
                  <div style={{ fontSize: 9.5, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.09em' }}>Update</div>
                  <div style={{ fontFamily: MONO, fontSize: 22, fontWeight: 500, color: '#e2e8f0', lineHeight: 1.15 }}>{epochText}</div>
                  <div style={{ fontSize: 10, color: phaseColor, marginTop: 2 }}>{phaseText}</div>
                </div>
                <div style={{
                  position: 'absolute', bottom: 12, left: 12, display: 'flex', alignItems: 'center', gap: 12,
                  padding: '7px 12px', borderRadius: 10, background: 'rgba(5,7,15,0.6)',
                  border: PANEL_BORDER, backdropFilter: 'blur(10px)', pointerEvents: 'none'
                }}>
                  {[['#2dd4bf', 'car'], ['#38bdf8', 'this episode'], ['#818cf8', 'past episodes'], ['rgba(226,232,240,0.6)', 'start line']].map(([c, l]) => (
                    <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 12, height: 2, borderRadius: 2, background: c }} />
                      <span style={{ fontSize: 10, color: '#94a3b8' }}>{l}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ height: 152, flexShrink: 0, display: 'flex', gap: 10 }}>
                <Panel style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', padding: '10px 12px' }}>
                  <InputVector bars={inputBars} inputSize={eng.inputSize()} showLabels />
                </Panel>
                <Panel style={{ width: 268, flexShrink: 0, padding: '10px 12px' }}>
                  <ActionSpread bars={actBars} showLegend />
                </Panel>
              </div>
            </div>

            <div style={{ width: rightW, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', paddingRight: 2 }}>
              <Panel style={{ flexShrink: 0, padding: '10px 12px 4px' }}>
                <Row>
                  <Label>Network · weights &amp; activations</Label>
                  <div style={{ fontFamily: MONO, fontSize: 10, color: bpColor }}>{bpText}</div>
                </Row>
                <canvas ref={setCanvas('net')} style={{ width: '100%', height: 250, display: 'block' }} />
                <NetLegend />
              </Panel>

              <Panel style={{ flexShrink: 0 }}>
                <LossHeader returnText={returnText} valueLossText={valueLossText} />
                <canvas ref={setCanvas('loss')} style={{ width: '100%', height: 132, display: 'block' }} />
              </Panel>

              <Panel style={{ flexShrink: 0, padding: '10px 12px 10px' }}>
                <Row style={{ marginBottom: 2 }}>
                  <Label>Gradient size per layer</Label>
                  <div style={{ fontFamily: MONO, fontSize: 10, color: gradFlagColor }}>{gradFlag}</div>
                </Row>
                <Hint style={{ marginBottom: 9 }}>
                  How strong the correction signal is as it travels back from the output.
                  Bars shrinking to nothing on the left means vanishing gradients.
                </Hint>
                <GradientRows rows={gradRows} />
              </Panel>

              <Panel style={{ flexShrink: 0 }}>
                <Row style={{ marginBottom: 2 }}>
                  <Label>Weight spread</Label>
                  <div style={{ fontFamily: MONO, fontSize: 10, color: '#475569' }}>update {snap ? snap.update : '—'}</div>
                </Row>
                <Hint style={{ marginBottom: 6 }}>Each row is one layer. The outline is where the weights started.</Hint>
                <canvas ref={setCanvas('hist')} style={{ width: '100%', height: 150, display: 'block' }} />
              </Panel>

              <Panel style={{ flexShrink: 0 }}>
                <Label style={{ marginBottom: 2 }}>Activation heatmap</Label>
                <Hint style={{ marginBottom: 6 }}>Which neurons light up for the sensor reading on screen.</Hint>
                <canvas ref={setCanvas('act')} style={{ width: '100%', height: 104, display: 'block' }} />
              </Panel>
            </div>
          </div>
        )}

        {s.layout === 'b' && (
          <div style={{ flex: 1, minWidth: 0, display: 'flex', gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <Panel style={{ flex: 1, minHeight: 0, padding: '12px 14px 8px', display: 'flex', flexDirection: 'column' }}>
                <Row style={{ flexShrink: 0 }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#e2e8f0' }}>The network, layer by layer</div>
                    <Hint style={{ fontSize: 11, marginTop: 2 }}>
                      Line thickness is weight strength, colour is its sign. Nodes brighten as they fire.
                      While a PPO update runs, amber pulses trace the gradient travelling backwards.
                    </Hint>
                  </div>
                  <div style={{ fontFamily: MONO, fontSize: 11, color: bpColor, whiteSpace: 'nowrap', paddingLeft: 12 }}>{bpText}</div>
                </Row>
                <canvas ref={setCanvas('net')} style={{ flex: 1, minHeight: 0, width: '100%', display: 'block', marginTop: 4 }} />
                <NetLegend withGradient />
              </Panel>

              <div style={{ height: 186, flexShrink: 0, display: 'flex', gap: 10 }}>
                <Panel style={{ flex: 1, minWidth: 0 }}>
                  <Label style={{ marginBottom: 2 }}>Activation heatmap</Label>
                  <Hint style={{ marginBottom: 4 }}>Which neurons light up for the sensor reading on screen.</Hint>
                  <canvas ref={setCanvas('act')} style={{ width: '100%', height: 120, display: 'block' }} />
                </Panel>
                <Panel style={{ flex: 1, minWidth: 0 }}>
                  <Row style={{ marginBottom: 2 }}>
                    <Label>Weight spread</Label>
                    <div style={{ fontFamily: MONO, fontSize: 10, color: '#475569' }}>update {snap ? snap.update : '—'}</div>
                  </Row>
                  <Hint style={{ marginBottom: 4 }}>One row per layer; the outline is where they started.</Hint>
                  <canvas ref={setCanvas('hist')} style={{ width: '100%', height: 120, display: 'block' }} />
                </Panel>
              </div>
            </div>

            <div style={{ width: rightW, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', paddingRight: 2 }}>
              <div style={{ flexShrink: 0, height: 236, position: 'relative', borderRadius: 14, overflow: 'hidden', border: PANEL_BORDER, background: '#070a14' }}>
                {trackCanvas}
                <div style={{
                  position: 'absolute', top: 9, left: 9, padding: '6px 9px', borderRadius: 9,
                  background: 'rgba(5,7,15,0.66)', border: '1px solid rgba(148,163,184,0.14)',
                  backdropFilter: 'blur(10px)', pointerEvents: 'none'
                }}>
                  <div style={{ fontSize: 9, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.09em' }}>Update</div>
                  <div style={{ fontFamily: MONO, fontSize: 17, color: '#e2e8f0', lineHeight: 1.15 }}>{epochText}</div>
                  <div style={{ fontSize: 9.5, color: phaseColor }}>{phaseText}</div>
                </div>
                <div style={{ position: 'absolute', bottom: 9, left: 9, right: 9, display: 'flex', gap: 6, pointerEvents: 'none' }}>
                  {hudStats.map(st => <StatTile key={st.label} stat={st} size="sm" />)}
                </div>
              </div>

              <Panel style={{ flexShrink: 0 }}>
                <LossHeader returnText={returnText} valueLossText={valueLossText} />
                <canvas ref={setCanvas('loss')} style={{ width: '100%', height: 126, display: 'block' }} />
              </Panel>

              <Panel style={{ flexShrink: 0, padding: '10px 12px 10px' }}>
                <Row style={{ marginBottom: 8 }}>
                  <Label>Gradient size per layer</Label>
                  <div style={{ fontFamily: MONO, fontSize: 10, color: gradFlagColor }}>{gradFlag}</div>
                </Row>
                <GradientRows rows={gradRows} />
              </Panel>

              <Panel style={{ flexShrink: 0, padding: '10px 12px 10px' }}>
                <ActionSpread bars={actBars} />
              </Panel>
            </div>
          </div>
        )}

        {s.layout === 'c' && (
          <div style={{ flex: 1, minWidth: 0, position: 'relative', borderRadius: 14, overflow: 'hidden', border: PANEL_BORDER, background: '#070a14' }}>
            {trackCanvas}

            <div style={{ position: 'absolute', top: 14, left: 14, display: 'flex', gap: 8, pointerEvents: 'none' }}>
              {hudStats.map(st => <StatTile key={st.label} stat={st} size="lg" />)}
            </div>

            <div style={{ position: 'absolute', top: 14, right: 14, bottom: 14, width: 252, display: 'flex', flexDirection: 'column', gap: 10, overflow: 'hidden' }}>
              <div style={{ flexShrink: 0, padding: '12px 14px 10px', borderRadius: 14, background: GLASS_BG, border: GLASS_BORDER, backdropFilter: 'blur(14px)' }}>
                <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontSize: 9.5, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.09em' }}>Update</div>
                    <div style={{ fontFamily: MONO, fontSize: 34, fontWeight: 500, color: '#e2e8f0', lineHeight: 1 }}>{epochText}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 10, color: phaseColor }}>{phaseText}</div>
                    <div style={{ fontFamily: MONO, fontSize: 10.5, color: '#34d399', marginTop: 3 }}>return {returnText}</div>
                    <div style={{ fontFamily: MONO, fontSize: 10.5, color: '#38bdf8' }}>vloss {valueLossText}</div>
                  </div>
                </div>
                <canvas ref={setCanvas('loss')} style={{ width: '100%', height: cBodyH < 560 ? 58 : 82, display: 'block', marginTop: 6 }} />
              </div>

              <div style={{
                flex: 1, minHeight: 120, display: 'flex', flexDirection: 'column', overflow: 'hidden',
                padding: '11px 13px 8px', borderRadius: 14, background: GLASS_BG, border: GLASS_BORDER, backdropFilter: 'blur(14px)'
              }}>
                <Row style={{ flexShrink: 0 }}>
                  <Label style={{ fontSize: 10, letterSpacing: '0.08em' }}>Network</Label>
                  <div style={{ fontFamily: MONO, fontSize: 9.5, color: bpColor }}>{bpText}</div>
                </Row>
                <canvas ref={setCanvas('net')} style={{ flex: 1, minHeight: 0, width: '100%', display: 'block' }} />
              </div>

              {cBodyH >= 470 && (
                <div style={{ flexShrink: 0, padding: '11px 13px', borderRadius: 14, background: GLASS_BG, border: GLASS_BORDER, backdropFilter: 'blur(14px)' }}>
                  <Row style={{ marginBottom: 7 }}>
                    <Label style={{ fontSize: 10, letterSpacing: '0.08em' }}>Gradients</Label>
                    <div style={{ fontFamily: MONO, fontSize: 9.5, color: gradFlagColor }}>{gradFlag}</div>
                  </Row>
                  <GradientRows rows={gradRows} compact />
                </div>
              )}
            </div>

            <div style={{ position: 'absolute', bottom: 14, left: 14, right: 278, display: 'flex', gap: 10, alignItems: 'flex-end' }}>
              <div style={{ flex: 1.55, minWidth: 0, padding: '11px 13px 9px', borderRadius: 14, background: GLASS_BG, border: GLASS_BORDER, backdropFilter: 'blur(14px)' }}>
                <InputVector bars={inputBars} inputSize={eng.inputSize()} showLabels={false} barsHeight={52} />
                <canvas ref={setCanvas('act')} style={{ width: '100%', height: 60, display: 'block', marginTop: 6 }} />
              </div>
              {vp.w >= 860 && (
                <div style={{ flex: 1, minWidth: 0, maxWidth: 280, padding: '11px 13px 10px', borderRadius: 14, background: GLASS_BG, border: GLASS_BORDER, backdropFilter: 'blur(14px)' }}>
                  <ActionSpread bars={actBars} />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ---------- update scrubber ---------- */}
      <div style={{
        height: 62, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 14, padding: '0 14px',
        borderTop: '1px solid rgba(148,163,184,0.10)', background: 'rgba(5,7,15,0.6)'
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1, width: 96, flexShrink: 0 }}>
          <span style={{ fontSize: 10, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Update timeline</span>
          <button
            onClick={() => patch({ scrub: -1 })}
            style={{
              width: 56, height: 19, borderRadius: 6,
              border: `1px solid ${s.scrub < 0 ? 'rgba(52,211,153,0.5)' : 'rgba(148,163,184,0.2)'}`,
              background: s.scrub < 0 ? 'rgba(52,211,153,0.12)' : 'transparent',
              color: s.scrub < 0 ? '#34d399' : '#94a3b8',
              fontFamily: MONO, fontSize: 9.5, fontWeight: 700, letterSpacing: '0.06em', cursor: 'pointer'
            }}
          >{s.scrub < 0 ? 'LIVE' : 'GO LIVE'}</button>
        </div>
        <div style={{ flex: 1, minWidth: 0, height: 40, display: 'flex', alignItems: 'flex-end', gap: 2 }}>
          <ScrubBars snaps={snaps} scrub={s.scrub} onPick={i => patch({ scrub: i })} />
          {!snaps.length && <div style={{ fontSize: 10.5, color: '#475569', whiteSpace: 'nowrap' }}>updates will appear here as they finish</div>}
        </div>
        <div style={{ width: 186, flexShrink: 0, textAlign: 'right' }}>
          <div style={{ fontSize: 10, color: '#64748b' }}>
            {snap ? (s.scrub < 0 ? 'Latest update' : 'Inspecting update ' + snap.update) : 'No updates yet'}
          </div>
          <div style={{ fontFamily: MONO, fontSize: 11.5, color: '#e2e8f0', marginTop: 2 }}>
            {snap
              ? `return ${snap.meanReturn.toFixed(1)} · kl ${snap.approxKL.toFixed(4)} · clip ${(snap.clipFrac * 100).toFixed(0)}% · σ ${snap.sigma[0].toFixed(2)}`
              : '—'}
          </div>
        </div>
      </div>

      {/* ---------- status strip ---------- */}
      <div style={{
        height: 26, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 16, padding: '0 14px',
        borderTop: '1px solid rgba(148,163,184,0.08)', background: '#080c16',
        fontFamily: MONO, fontSize: 10.5, color: '#64748b'
      }}>
        <span>ppo · gae · adam</span>
        <span>lr {s.lr.toExponential(1)}</span>
        <span>γ {s.gamma.toFixed(2)}</span>
        <span>λ {s.lam.toFixed(2)}</span>
        <span>clip {s.clip.toFixed(2)}</span>
        <span>ent {s.entCoef.toFixed(3)}</span>
        <span style={{ marginLeft: 'auto', color: '#475569' }}>
          {CARS} cars · rollout {s.rolloutSteps * CARS} steps · reward = lap progress − crashes
        </span>
      </div>
    </div>
  )
}

const topGhost: React.CSSProperties = {
  height: 32, padding: '0 12px', borderRadius: 9, border: '1px solid rgba(148,163,184,0.18)',
  background: 'rgba(148,163,184,0.06)', color: '#cbd5e1', fontFamily: 'inherit', fontSize: 12.5,
  fontWeight: 500, cursor: 'pointer'
}

const topCaption: React.CSSProperties = {
  fontSize: 10.5, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.07em'
}

function LossHeader({ returnText, valueLossText }: { returnText: string; valueLossText: string }) {
  return (
    <Row style={{ marginBottom: 2 }}>
      <Label>Return per update</Label>
      <div style={{ display: 'flex', gap: 10 }}>
        <span style={{ fontFamily: MONO, fontSize: 10, color: '#34d399' }}>return {returnText}</span>
        <span style={{ fontFamily: MONO, fontSize: 10, color: '#38bdf8' }}>vloss {valueLossText}</span>
      </div>
    </Row>
  )
}

function ScrubBars({ snaps, scrub, onPick }: {
  snaps: Engine['snaps']; scrub: number; onPick: (i: number) => void
}) {
  if (!snaps.length) return null
  const lo = Math.min(...snaps.map(x => x.meanReturn))
  const hi = Math.max(...snaps.map(x => x.meanReturn))
  const active = scrub < 0 ? snaps.length - 1 : scrub
  return (
    <>
      {snaps.map((sn, i) => (
        <div
          key={sn.update}
          onClick={() => onPick(i)}
          role="button"
          aria-label={`Update ${sn.update}, return ${sn.meanReturn.toFixed(1)}`}
          style={{ flex: 1, minWidth: 2, maxWidth: 15, height: '100%', display: 'flex', alignItems: 'flex-end', cursor: 'pointer' }}
        >
          <div style={{
            width: '100%',
            height: (14 + ((sn.meanReturn - lo) / ((hi - lo) || 1)) * 86).toFixed(1) + '%',
            minHeight: 2, borderRadius: 2,
            background: active === i ? '#e2e8f0' : 'rgba(52,211,153,0.45)'
          }} />
        </div>
      ))}
    </>
  )
}
