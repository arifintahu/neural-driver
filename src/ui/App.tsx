import React, { useEffect, useRef, useState } from 'react'
import { AppBar, Toolbar, Typography, Button, Box, Grid, Paper, Select, MenuItem, FormControl, InputLabel, TextField, Card, CardContent, Snackbar, Alert, Accordion, AccordionSummary, AccordionDetails, Stack } from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts'
import { Simulation } from '../sim/Simulation'
import { TimeTrialScenario } from '../scenarios/timeTrial'
import { ObstaclesScenario } from '../scenarios/obstacles'
import { MultiCarScenario } from '../scenarios/multiCar'
import { NNEditorReact } from './NNEditorReact'
import { TrainingControlsReact } from './TrainingControlsReact'
import { exportTrack, importTrack } from '../io/trackIO'
import { SensorsPanelReact } from './SensorsPanelReact'
import { ScenarioParamsReact } from './ScenarioParamsReact'
import { PresetsPanelReact } from './PresetsPanelReact'
import { ControlsPanelReact } from './ControlsPanelReact'
import { StatusBarReact } from './StatusBarReact'
import { emitNotify } from './Notify'

import { TRACK_PRESETS } from '../scenarios/tracks'

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [sim, setSim] = useState<Simulation | null>(null)
  const [speed, setSpeed] = useState(0)
  const [reward, setReward] = useState(0)
  const [collisions, setCollisions] = useState(0)
  const [lap, setLap] = useState(0)
  const [scenario, setScenario] = useState('timeTrial')
  const [trackPreset, setTrackPreset] = useState(TRACK_PRESETS[0].name)
  const [speedHistory, setSpeedHistory] = useState<number[]>([])
  const [collisionsHistory, setCollisionsHistory] = useState<number[]>([])
  const [rewardHistory, setRewardHistory] = useState<number[]>([])
  const [snack, setSnack] = useState<{ open: boolean; msg: string }>({ open: false, msg: '' })
  const metricsRef = useRef<{ speed: number; lap: number; collisions: number; reward: number }>({ speed: 0, lap: 0, collisions: 0, reward: 0 })

  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return
    const resizeCanvas = () => {
      const r = container.getBoundingClientRect()
      const w = Math.floor(r.width)
      const h = Math.floor(r.height)
      if (w > 0 && h > 0) { canvas.width = w; canvas.height = h }
    }
    resizeCanvas()
    const s = new Simulation(canvas)
    s.setScenario(new TimeTrialScenario())
    s.setOnMetricsUpdate((m) => { metricsRef.current = m })
    s.start()
    setSim(s)
    const ro = new ResizeObserver(() => { resizeCanvas(); s.regenerateTrack({}) })
    ro.observe(container)
    const onNotify = (e: any) => setSnack({ open: true, msg: e.detail?.message || '' })
    window.addEventListener('notify', onNotify)
    return () => { s.pause(); window.removeEventListener('notify', onNotify); ro.disconnect() }
  }, [])

  useEffect(() => {
    const id = setInterval(() => {
      const { speed: spd, lap: lp, collisions: col, reward: rew } = metricsRef.current
      setSpeed(spd)
      setLap(lp)
      setCollisions(col)
      // Only update reward from simulation if NOT training (simple heuristic)
      // Or just let simulation override it for the overlay, while training updates the history?
      // Let's show simulation reward in overlay for now.
      setReward(rew)

      setSpeedHistory(prev => [...prev.slice(-199), spd])
      setCollisionsHistory(prev => [...prev.slice(-199), col])
    }, 200)
    return () => clearInterval(id)
  }, [])

  const applyScenario = () => {
    if (!sim) return
    if (scenario === 'timeTrial') sim.setScenario(new TimeTrialScenario())
    if (scenario === 'obstacles') sim.setScenario(new ObstaclesScenario())
    if (scenario === 'multiCar') sim.setScenario(new MultiCarScenario())
  }

  const applyTrackPreset = (name: string) => {
    if (!sim) return
    const preset = TRACK_PRESETS.find(p => p.name === name)
    if (preset) {
      const canvas = canvasRef.current
      if (canvas) {
        const t = preset.generate(canvas.width, canvas.height)
        const w = sim.getWorld()
        w.track = t
        // Reset vehicles to new track start
        for (const v of w.vehicles) {
          v.x = t.startX
          v.y = t.startY
          v.vx = 0; v.vy = 0
          const h = Math.atan2(t.centerline[1].y - t.centerline[0].y, t.centerline[1].x - t.centerline[0].x)
          v.heading = h
          v.lap = 0; v.progressIdx = 0; v.collisions = 0
        }
        setTrackPreset(name)
        emitNotify(`Track changed to ${name}`)
      }
    }
  }

  const exportCurrentTrack = () => { if (sim) exportTrack(sim.getWorld().track) }
  const importTrackFile = async (file: File) => {
    const t = await importTrack(file)
    if (!sim) return
    const w = sim.getWorld()
    w.track = t
  }

  return (
    <Box sx={{ height: '100vh', display: 'flex', flexDirection: 'column', bgcolor: 'background.default', overflow: 'hidden' }}>
      <AppBar position="static" color="transparent" elevation={0}>
        <Toolbar sx={{ gap: 2 }}>
          <Typography variant="h6" sx={{ flexGrow: 1, background: 'linear-gradient(45deg, #38bdf8 30%, #818cf8 90%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            2D Self-Driving Car Simulation
          </Typography>
          <Button variant="outlined" color="primary" onClick={() => sim?.start()}>Start</Button>
          <Button variant="outlined" color="warning" onClick={() => sim?.pause()}>Pause</Button>
          <Button variant="outlined" color="error" onClick={() => sim?.reset()}>Reset</Button>
        </Toolbar>
      </AppBar>

      <Grid container sx={{ flex: 1, overflow: 'hidden' }}>
        <Grid item xs={12} md={8} lg={9} sx={{ position: 'relative', bgcolor: '#020617', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRight: '1px solid rgba(148, 163, 184, 0.1)' }} ref={containerRef}>
          <canvas ref={canvasRef} id="simCanvas" tabIndex={0} style={{ outline: 'none', width: '100%', height: '100%' }} />

          {/* Overlay Stats */}
          <Box sx={{ position: 'absolute', top: 16, left: 16, display: 'flex', gap: 2, pointerEvents: 'none' }}>
            <Paper sx={{ p: 1.5, minWidth: 100, bgcolor: 'rgba(15, 23, 42, 0.8)', backdropFilter: 'blur(8px)' }}>
              <Typography variant="subtitle2" color="text.secondary">Speed</Typography>
              <Typography variant="h6" color="primary">{speed.toFixed(1)} <Typography component="span" variant="caption" color="text.secondary">km/h</Typography></Typography>
            </Paper>
            <Paper sx={{ p: 1.5, minWidth: 100, bgcolor: 'rgba(15, 23, 42, 0.8)', backdropFilter: 'blur(8px)' }}>
              <Typography variant="subtitle2" color="text.secondary">Lap</Typography>
              <Typography variant="h6" color="secondary">{lap}</Typography>
            </Paper>
            <Paper sx={{ p: 1.5, minWidth: 100, bgcolor: 'rgba(15, 23, 42, 0.8)', backdropFilter: 'blur(8px)' }}>
              <Typography variant="subtitle2" color="text.secondary">Reward</Typography>
              <Typography variant="h6" color="success.main">{reward.toFixed(1)}</Typography>
            </Paper>
          </Box>
        </Grid>

        <Grid item xs={12} md={4} lg={3} sx={{ height: '100%', overflowY: 'auto', bgcolor: 'background.paper', borderLeft: '1px solid rgba(148, 163, 184, 0.1)' }}>
          <Box sx={{ p: 0 }}>
            <Accordion defaultExpanded disableGutters elevation={0} sx={{ '&:before': { display: 'none' }, borderBottom: '1px solid rgba(0,0,0,0.1)' }}>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'primary.main' }}>SIMULATION</Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ p: 2, pt: 0 }}>
                <Stack spacing={2}>
                  <FormControl size="small" fullWidth>
                    <InputLabel id="scenario-label">Scenario</InputLabel>
                    <Select labelId="scenario-label" value={scenario} label="Scenario" onChange={(e) => setScenario(e.target.value)}>
                      <MenuItem value={'timeTrial'}>Time Trial</MenuItem>
                      <MenuItem value={'obstacles'}>Obstacle Course</MenuItem>
                      <MenuItem value={'multiCar'}>Multi-car Race</MenuItem>
                    </Select>
                  </FormControl>
                  <Button variant="contained" size="small" fullWidth onClick={() => { applyScenario(); emitNotify('Scenario applied') }}>
                    Apply Scenario
                  </Button>

                  <FormControl size="small" fullWidth sx={{ mt: 1 }}>
                    <InputLabel id="track-label">Track</InputLabel>
                    <Select labelId="track-label" value={trackPreset} label="Track" onChange={(e) => applyTrackPreset(e.target.value)}>
                      {TRACK_PRESETS.map(p => <MenuItem key={p.name} value={p.name}>{p.name}</MenuItem>)}
                    </Select>
                  </FormControl>
                  <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
                    <Button variant="outlined" size="small" onClick={() => { exportCurrentTrack(); emitNotify('Track exported') }}>Export</Button>
                    <Button variant="outlined" size="small" component="label">
                      Import
                      <input hidden type="file" accept="application/json" onChange={e => { const f = e.target.files?.[0]; if (f) { importTrackFile(f); emitNotify('Track imported') } }} />
                    </Button>
                  </Box>
                  <PresetsPanelReact />
                </Stack>
              </AccordionDetails>
            </Accordion>

            <Accordion disableGutters elevation={0} sx={{ '&:before': { display: 'none' }, borderBottom: '1px solid rgba(0,0,0,0.1)' }}>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'secondary.main' }}>VEHICLE</Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ p: 2, pt: 0 }}>
                <Stack spacing={2}>
                  <ControlsPanelReact sim={sim} />
                  <SensorsPanelReact sim={sim} />
                  <ScenarioParamsReact sim={sim} />
                </Stack>
              </AccordionDetails>
            </Accordion>

            <Accordion disableGutters elevation={0} sx={{ '&:before': { display: 'none' }, borderBottom: '1px solid rgba(0,0,0,0.1)' }}>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'success.main' }}>AI TRAINING</Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ p: 2, pt: 0 }}>
                <Stack spacing={2}>
                  <NNEditorReact />
                  <TrainingControlsReact sim={sim} onRewardUpdate={(r) => { setReward(r); setRewardHistory(prev => [...prev.slice(-199), r]) }} />
                </Stack>
              </AccordionDetails>
            </Accordion>

            <Accordion defaultExpanded disableGutters elevation={0} sx={{ '&:before': { display: 'none' } }}>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'info.main' }}>ANALYSIS</Typography>
              </AccordionSummary>
              <AccordionDetails sx={{ p: 2, pt: 0 }}>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <Box sx={{ height: 100 }}>
                    <Typography variant="caption" color="text.secondary" gutterBottom>Speed History</Typography>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={speedHistory.map((r, i) => ({ i, r }))}>
                        <XAxis dataKey="i" hide />
                        <YAxis domain={['auto', 'auto']} hide />
                        <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: 8 }} itemStyle={{ color: '#f1f5f9' }} />
                        <Line type="monotone" dataKey="r" stroke="#38bdf8" strokeWidth={2} dot={false} isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </Box>
                  <Box sx={{ height: 100 }}>
                    <Typography variant="caption" color="text.secondary" gutterBottom>Reward History</Typography>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={rewardHistory.map((r, i) => ({ i, r }))}>
                        <XAxis dataKey="i" hide />
                        <YAxis domain={['auto', 'auto']} hide />
                        <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: 8 }} itemStyle={{ color: '#f1f5f9' }} />
                        <Line type="monotone" dataKey="r" stroke="#818cf8" strokeWidth={2} dot={false} isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </Box>
                </Box>
              </AccordionDetails>
            </Accordion>
          </Box>
        </Grid>
      </Grid>

      <StatusBarReact />
      <Snackbar open={snack.open} autoHideDuration={2000} onClose={() => setSnack({ open: false, msg: '' })}>
        <Alert severity="success" variant="filled" sx={{ width: '100%', borderRadius: 2 }}>{snack.msg}</Alert>
      </Snackbar>
    </Box>
  )
}
