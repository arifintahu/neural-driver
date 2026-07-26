import React, { useEffect, useState } from 'react'
import { Box, Button, FormControl, InputLabel, Select, MenuItem, TextField, Stack, Typography } from '@mui/material'
import { LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts'
import { Simulation } from '../sim/Simulation'
import { Environment } from '../ai/rl/Environment'
import { Agent } from '../ai/rl/Agent'
import { TrainerRL } from '../ai/rl/TrainerRL'
import { Population } from '../ai/ga/Population'
import { TrainerGA } from '../ai/ga/TrainerGA'
import { Network } from '../ai/nn/Network'
import { downloadModel, uploadModel } from '../io/modelIO'

export function TrainingControlsReact({ sim, onRewardUpdate }: { sim: Simulation | null, onRewardUpdate?: (r: number) => void }) {
  const [algo, setAlgo] = useState<'backprop' | 'ga'>('backprop')
  const [lr, setLr] = useState(0.001)
  const [pop, setPop] = useState(20)
  const [mut, setMut] = useState(0.1)
  const [running, setRunning] = useState(false)
  const [net, setNet] = useState<Network | null>(null)
  const [rewardHistory, setRewardHistory] = useState<number[]>([])

  useEffect(() => {
    const el = document.getElementById('nn-specs')
    if (!el) return
    const observer = new MutationObserver(() => { try { const specs = JSON.parse(el.textContent || '[]'); if (sim) { const inputSize = sim.getStateVector().length; setNet(new Network(inputSize, specs)) } } catch { } })
    observer.observe(el, { childList: true })
    return () => observer.disconnect()
  }, [sim])

  useEffect(() => {
    try {
      const cfg = localStorage.getItem('train-cfg')
      if (cfg) {
        const o = JSON.parse(cfg)
        setAlgo(o.algo || 'backprop')
        setLr(o.lr ?? 0.001)
        setPop(o.pop ?? 20)
        setMut(o.mut ?? 0.1)
      }
    } catch { }
  }, [])

  useEffect(() => {
    const o = { algo, lr, pop, mut }
    localStorage.setItem('train-cfg', JSON.stringify(o))
  }, [algo, lr, pop, mut])

  const runningRef = React.useRef(false)

  const start = () => {
    console.log('Train button clicked, sim:', !!sim, 'net:', !!net)
    if (!sim) {
      console.error('Cannot start training: simulation is null')
      return
    }

    // Force network creation if it doesn't exist
    let networkToUse = net
    if (!networkToUse) {
      console.log('Network is null, creating from specs...')
      const el = document.getElementById('nn-specs')
      if (el) {
        try {
          const specs = JSON.parse(el.textContent || '[]')
          const inputSize = sim.getStateVector().length
          networkToUse = new Network(inputSize, specs)
          setNet(networkToUse)
          console.log('Created network with', specs.length, 'layers, input size:', inputSize)
        } catch (e) {
          console.error('Failed to create network:', e)
          return
        }
      } else {
        console.error('Cannot find nn-specs element')
        return
      }
    }

    networkToUse.lr = lr
    const env = new Environment(sim.getWorld())

    // Pause the simulation's internal timer and disable auto-drive
    // The training environment will handle world.update() calls
    sim.pause()
    sim.setAutoDriveEnabled(false)

    setRunning(true)
    runningRef.current = true

    if (algo === 'ga') {
      const population = new Population(networkToUse, pop)
      const ga = new TrainerGA(env, mut)
      ga.reset(pop)
      const loop = () => {
        if (!runningRef.current) return
        // Run 10 steps per frame to keep UI responsive but training fast
        const res = ga.step(population, () => sim.getStateVector(), 10)
        if (res.done && res.bestScore !== undefined) {
          console.log('GA episode complete, score:', res.bestScore)
          setRewardHistory(prev => [...prev.slice(-199), res.bestScore!])
          if (onRewardUpdate) onRewardUpdate(res.bestScore!)
        }
        requestAnimationFrame(loop)
      }
      console.log('Starting GA training with population:', pop)
      loop()
    } else {
      const agent = new Agent(networkToUse)
      const trainer = new TrainerRL(env, agent)
      trainer.reset()
      const loop = () => {
        if (!runningRef.current) return
        // Run 10 steps per frame
        const res = trainer.step(10, () => sim.getStateVector())
        if (res.done && res.reward !== undefined) {
          console.log('RL episode complete, reward:', res.reward)
          setRewardHistory(prev => [...prev.slice(-199), res.reward!])
          if (onRewardUpdate) onRewardUpdate(res.reward!)
        }
        requestAnimationFrame(loop)
      }
      console.log('Starting RL training')
      loop()
    }
  }

  const stop = () => {
    setRunning(false)
    runningRef.current = false
    // Restart simulation and re-enable auto-drive
    if (sim) {
      sim.setAutoDriveEnabled(true)
      sim.start()
    }
  }

  return (
    <Box>
      <Stack spacing={2}>
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
          <FormControl size="small" fullWidth>
            <InputLabel id="algo-label">Algorithm</InputLabel>
            <Select labelId="algo-label" value={algo} label="Algorithm" onChange={e => setAlgo(e.target.value as any)}>
              <MenuItem value={'backprop'}>Backprop</MenuItem>
              <MenuItem value={'ga'}>Genetic</MenuItem>
            </Select>
          </FormControl>
          <TextField size="small" type="number" label="Learning Rate" inputProps={{ step: 0.0001 }} value={lr} onChange={e => setLr(parseFloat(e.target.value) || 0)} />
          <TextField size="small" type="number" label="Population" value={pop} onChange={e => setPop(parseInt(e.target.value, 10) || 0)} />
          <TextField size="small" type="number" label="Mutation" value={mut} onChange={e => setMut(parseFloat(e.target.value) || 0)} />
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
          <Button variant="contained" onClick={start} disabled={running}>Train</Button>
          <Button variant="outlined" color="error" onClick={stop} disabled={!running}>Stop</Button>
          <Button variant="outlined" onClick={() => { if (net) downloadModel(net) }}>Export Model</Button>
          <Button variant="outlined" component="label">
            Import Model
            <input hidden type="file" accept="application/json" onChange={async e => { const f = e.target.files?.[0]; if (!f) return; const n = await uploadModel(f); setNet(n) }} />
          </Button>
        </Box>

        {!net && (
          <Box sx={{ p: 2, bgcolor: 'info.dark', borderRadius: 1, border: '1px solid', borderColor: 'info.main' }}>
            <Typography variant="caption" color="info.light">
              Configure a neural network above to enable training
            </Typography>
          </Box>
        )}

        <Box sx={{ height: 160, mt: 2 }}>
          <Typography variant="subtitle2" gutterBottom>Training Progress</Typography>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rewardHistory.map((r, i) => ({ i, r }))}>
              <XAxis dataKey="i" hide />
              <YAxis domain={['auto', 'auto']} hide />
              <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: 8 }} itemStyle={{ color: '#f1f5f9' }} />
              <Line type="monotone" dataKey="r" stroke="#38bdf8" strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </Box>
      </Stack>
    </Box>
  )
}
