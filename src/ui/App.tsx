import React, { useEffect, useRef, useState } from 'react'
import { AppBar, Toolbar, Typography, Button, Box, Grid, Paper, Select, MenuItem, FormControl, InputLabel, TextField, Card, CardContent, Snackbar, Alert } from '@mui/material'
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

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [sim, setSim] = useState<Simulation | null>(null)
  const [speed, setSpeed] = useState(0)
  const [reward, setReward] = useState(0)
  const [collisions, setCollisions] = useState(0)
  const [lap, setLap] = useState(0)
  const [scenario, setScenario] = useState('timeTrial')
  const [speedHistory, setSpeedHistory] = useState<number[]>([])
  const [collisionsHistory, setCollisionsHistory] = useState<number[]>([])
  const [rewardHistory, setRewardHistory] = useState<number[]>([])
  const [snack, setSnack] = useState<{ open: boolean; msg: string }>({ open: false, msg: '' })
  const metricsRef = useRef<{ speed: number; lap: number; collisions: number }>({ speed: 0, lap: 0, collisions: 0 })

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
      const { speed: spd, lap: lp, collisions: col } = metricsRef.current
      setSpeed(spd)
      setLap(lp)
      setCollisions(col)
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

  const exportCurrentTrack = () => { if (sim) exportTrack(sim.getWorld().track) }
  const importTrackFile = async (file: File) => {
    const t = await importTrack(file)
    if (!sim) return
    const w = sim.getWorld()
    w.track = t
  }

  return (
    <Box sx={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <AppBar position="static">
        <Toolbar>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>2D Self-Driving Car Simulation</Typography>
          <Button color="inherit" onClick={() => sim?.start()}>Start</Button>
          <Button color="inherit" onClick={() => sim?.pause()}>Pause</Button>
          <Button color="inherit" onClick={() => sim?.reset()}>Reset</Button>
        </Toolbar>
      </AppBar>
      <Grid container sx={{ flex: 1 }}>
        <Grid item xs={12} md={7} sx={{ background: '#202020', display: 'flex', alignItems: 'center', justifyContent: 'center' }} ref={containerRef}>
          <canvas ref={canvasRef} id="simCanvas" tabIndex={0} style={{ background: '#1a1a1a', border: '1px solid #333', width: '100%', height: '100%' }} />
        </Grid>
        <Grid item xs={12} md={5}>
          <Box sx={{ p: 2 }}>
            <Paper sx={{ p: 2, mb: 2 }}>
              <Typography variant="subtitle1">Scenario</Typography>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mt: 1 }}>
                <FormControl size="small" sx={{ minWidth: 180 }}>
                  <InputLabel id="scenario-label">Scenario</InputLabel>
                  <Select labelId="scenario-label" value={scenario} label="Scenario" onChange={(e) => setScenario(e.target.value)}>
                    <MenuItem value={'timeTrial'}>Time Trial</MenuItem>
                    <MenuItem value={'obstacles'}>Obstacle Course</MenuItem>
                    <MenuItem value={'multiCar'}>Multi-car</MenuItem>
                  </Select>
                </FormControl>
                <Button variant="contained" onClick={() => { applyScenario(); emitNotify('Scenario applied') }}>Apply</Button>
              </Box>
            </Paper>
            <Paper sx={{ p: 2, mb: 2 }}>
              <Typography variant="subtitle1">Tracks</Typography>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mt: 1 }}>
                <Button variant="outlined" onClick={() => { exportCurrentTrack(); emitNotify('Track exported') }}>Export Track</Button>
                <Button variant="outlined" component="label">Import Track<input hidden type="file" accept="application/json" onChange={e => { const f = e.target.files?.[0]; if (f) { importTrackFile(f); emitNotify('Track imported') } }} /></Button>
              </Box>
            </Paper>
            <Paper sx={{ p: 2, mb: 2 }}>
              <Typography variant="subtitle1">Neural Network</Typography>
              <NNEditorReact />
            </Paper>
            <Paper sx={{ p: 2, mb: 2 }}>
              <Typography variant="subtitle1">Training</Typography>
              <TrainingControlsReact sim={sim} onRewardUpdate={(r) => setRewardHistory(prev => [...prev.slice(-199), r])} />
            </Paper>
            <SensorsPanelReact sim={sim} />
            <ScenarioParamsReact sim={sim} />
            <ControlsPanelReact sim={sim} />
            <PresetsPanelReact />
            <Grid container spacing={1}>
              <Grid item xs={6}><Card><CardContent><div>Speed: {speed.toFixed(2)}</div></CardContent></Card></Grid>
              <Grid item xs={6}><Card><CardContent><div>Lap: {lap}</div></CardContent></Card></Grid>
              <Grid item xs={6}><Card><CardContent><div>Reward: {reward.toFixed(2)}</div></CardContent></Card></Grid>
              <Grid item xs={6}><Card><CardContent><div>Collisions: {collisions}</div></CardContent></Card></Grid>
            </Grid>
            <Grid container spacing={1} sx={{ mt: 1 }}>
              <Grid item xs={12} md={4}>
                <Paper sx={{ p: 1 }}>
                  <Typography variant="subtitle2">Speed History</Typography>
                  <Box sx={{ height: 160 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={speedHistory.map((r, i) => ({ i, r }))}>
                        <XAxis dataKey="i" hide />
                        <YAxis domain={['auto', 'auto']} />
                        <Tooltip />
                        <Line type="monotone" dataKey="r" stroke="#2dd4bf" dot={false} isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </Box>
                </Paper>
              </Grid>
              <Grid item xs={12} md={4}>
                <Paper sx={{ p: 1 }}>
                  <Typography variant="subtitle2">Reward</Typography>
                  <Box sx={{ height: 160 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={rewardHistory.map((r, i) => ({ i, r }))}>
                        <XAxis dataKey="i" hide />
                        <YAxis domain={['auto', 'auto']} />
                        <Tooltip />
                        <Line type="monotone" dataKey="r" stroke="#1976d2" dot={false} isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </Box>
                </Paper>
              </Grid>
              <Grid item xs={12} md={4}>
                <Paper sx={{ p: 1 }}>
                  <Typography variant="subtitle2">Collisions</Typography>
                  <Box sx={{ height: 160 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={collisionsHistory.map((r, i) => ({ i, r }))}>
                        <XAxis dataKey="i" hide />
                        <YAxis domain={['auto', 'auto']} />
                        <Tooltip />
                        <Line type="monotone" dataKey="r" stroke="#ef4444" dot={false} isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </Box>
                </Paper>
              </Grid>
            </Grid>
          </Box>
        </Grid>
      </Grid>
      <StatusBarReact />
      <Snackbar open={snack.open} autoHideDuration={2000} onClose={() => setSnack({ open: false, msg: '' })}>
        <Alert severity="success" sx={{ width: '100%' }}>{snack.msg}</Alert>
      </Snackbar>
    </Box>
  )
}
