import React, { useState } from 'react'
import { Paper, Typography, Stack, TextField, Button, Box } from '@mui/material'
import { Simulation } from '../sim/Simulation'

export function ScenarioParamsReact({ sim }: { sim: Simulation | null }) {
  const [trackWidth, setTrackWidth] = useState(() => { try { const s = localStorage.getItem('scenario-cfg'); return s ? JSON.parse(s).trackWidth ?? 120 : 120 } catch { return 120 } })
  const [points, setPoints] = useState(() => { try { const s = localStorage.getItem('scenario-cfg'); return s ? JSON.parse(s).points ?? 64 : 64 } catch { return 64 } })
  const [rxScale, setRxScale] = useState(() => { try { const s = localStorage.getItem('scenario-cfg'); return s ? JSON.parse(s).rxScale ?? 0.35 : 0.35 } catch { return 0.35 } })
  const [ryScale, setRyScale] = useState(() => { try { const s = localStorage.getItem('scenario-cfg'); return s ? JSON.parse(s).ryScale ?? 0.25 : 0.25 } catch { return 0.25 } })
  const [obstacleDensity, setObstacleDensity] = useState(() => { try { const s = localStorage.getItem('scenario-cfg'); return s ? JSON.parse(s).obstacleDensity ?? 0.125 : 0.125 } catch { return 0.125 } })

  const apply = () => {
    if (!sim) return
    sim.regenerateTrack({ trackWidth, points, rxScale, ryScale })
    sim.getWorld().obstacleDensity = obstacleDensity
    localStorage.setItem('scenario-cfg', JSON.stringify({ trackWidth, points, rxScale, ryScale, obstacleDensity }))
  }

  React.useEffect(() => {
    const handler = () => {
      try {
        const cfg = JSON.parse(localStorage.getItem('scenario-cfg') || '{}')
        setTrackWidth(cfg.trackWidth ?? trackWidth)
        setPoints(cfg.points ?? points)
        setRxScale(cfg.rxScale ?? rxScale)
        setRyScale(cfg.ryScale ?? ryScale)
        setObstacleDensity(cfg.obstacleDensity ?? obstacleDensity)
        apply()
      } catch { }
    }
    window.addEventListener('apply-scenario', handler)
    return () => window.removeEventListener('apply-scenario', handler)
  }, [sim, trackWidth, points, rxScale, ryScale, obstacleDensity])

  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="subtitle1" gutterBottom>Scenario Parameters</Typography>
      <Stack spacing={2}>
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
          <TextField size="small" label="Track Width" type="number" value={trackWidth} onChange={e => setTrackWidth(parseInt(e.target.value, 10) || 0)} />
          <TextField size="small" label="Points" type="number" value={points} onChange={e => setPoints(parseInt(e.target.value, 10) || 0)} />
          <TextField size="small" label="rxScale" type="number" inputProps={{ step: 0.01 }} value={rxScale} onChange={e => setRxScale(parseFloat(e.target.value) || 0)} />
          <TextField size="small" label="ryScale" type="number" inputProps={{ step: 0.01 }} value={ryScale} onChange={e => setRyScale(parseFloat(e.target.value) || 0)} />
          <TextField size="small" label="Obstacle Density" type="number" inputProps={{ step: 0.01 }} value={obstacleDensity} onChange={e => setObstacleDensity(parseFloat(e.target.value) || 0)} />
        </Box>
        <Button variant="contained" fullWidth onClick={apply}>Apply Parameters</Button>
      </Stack>
    </Paper>
  )
}
