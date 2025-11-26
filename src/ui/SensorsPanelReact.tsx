import React, { useEffect, useState } from 'react'
import { Box, Paper, Typography, Stack, TextField, Button } from '@mui/material'
import { Simulation } from '../sim/Simulation'
import { LidarSensor } from '../sensors/LidarSensor'
import { UltrasonicSensor } from '../sensors/UltrasonicSensor'
import { CameraSensor } from '../sensors/CameraSensor'

export function SensorsPanelReact({ sim }: { sim: Simulation | null }) {
  const [beams, setBeams] = useState(() => { try { const s = localStorage.getItem('sensors-cfg'); return s ? JSON.parse(s).beams ?? 24 : 24 } catch { return 24 } })
  const [fov, setFov] = useState(() => { try { const s = localStorage.getItem('sensors-cfg'); return s ? JSON.parse(s).fov ?? Math.PI * 1.5 : Math.PI * 1.5 } catch { return Math.PI * 1.5 } })
  const [range, setRange] = useState(() => { try { const s = localStorage.getItem('sensors-cfg'); return s ? JSON.parse(s).range ?? 300 : 300 } catch { return 300 } })
  const [ultraRange, setUltraRange] = useState(() => { try { const s = localStorage.getItem('sensors-cfg'); return s ? JSON.parse(s).ultraRange ?? 100 : 100 } catch { return 100 } })
  const [ultraWidth, setUltraWidth] = useState(() => { try { const s = localStorage.getItem('sensors-cfg'); return s ? JSON.parse(s).ultraWidth ?? Math.PI / 12 : Math.PI / 12 } catch { return Math.PI / 12 } })
  const [camW, setCamW] = useState(() => { try { const s = localStorage.getItem('sensors-cfg'); return s ? JSON.parse(s).camW ?? 120 : 120 } catch { return 120 } })
  const [camH, setCamH] = useState(() => { try { const s = localStorage.getItem('sensors-cfg'); return s ? JSON.parse(s).camH ?? 80 : 80 } catch { return 80 } })
  const [camDS, setCamDS] = useState(() => { try { const s = localStorage.getItem('sensors-cfg'); return s ? JSON.parse(s).camDS ?? 4 : 4 } catch { return 4 } })

  const apply = () => {
    if (!sim) return
    const sensors = [new LidarSensor(beams, fov, range), new UltrasonicSensor(ultraRange, ultraWidth), new CameraSensor(camW, camH, Math.PI / 3, camDS)]
      ; (sim as any).setSensors?.(sensors)
    localStorage.setItem('sensors-cfg', JSON.stringify({ beams, fov, range, ultraRange, ultraWidth, camW, camH, camDS }))
  }

  useEffect(() => {
    const handler = () => {
      try {
        const cfg = JSON.parse(localStorage.getItem('sensors-cfg') || '{}')
        setBeams(cfg.beams ?? beams)
        setFov(cfg.fov ?? fov)
        setRange(cfg.range ?? range)
        setUltraRange(cfg.ultraRange ?? ultraRange)
        setUltraWidth(cfg.ultraWidth ?? ultraWidth)
        setCamW(cfg.camW ?? camW)
        setCamH(cfg.camH ?? camH)
        setCamDS(cfg.camDS ?? camDS)
        apply()
      } catch { }
    }
    window.addEventListener('apply-sensors', handler)
    return () => window.removeEventListener('apply-sensors', handler)
  }, [sim, beams, fov, range, ultraRange, ultraWidth, camW, camH, camDS])

  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="subtitle1" gutterBottom>Sensors Configuration</Typography>
      <Stack spacing={2}>
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
          <TextField size="small" label="Lidar Beams" type="number" value={beams} onChange={e => { const v = parseInt(e.target.value, 10) || 0; setBeams(v) }} />
          <TextField size="small" label="Lidar FOV" type="number" inputProps={{ step: 0.1 }} value={fov} onChange={e => { const v = parseFloat(e.target.value) || 0; setFov(v) }} />
          <TextField size="small" label="Lidar Range" type="number" value={range} onChange={e => { const v = parseInt(e.target.value, 10) || 0; setRange(v) }} />
          <TextField size="small" label="Ultra Range" type="number" value={ultraRange} onChange={e => { const v = parseInt(e.target.value, 10) || 0; setUltraRange(v) }} />
          <TextField size="small" label="Ultra Width" type="number" inputProps={{ step: 0.1 }} value={ultraWidth} onChange={e => { const v = parseFloat(e.target.value) || 0; setUltraWidth(v) }} />
          <TextField size="small" label="Cam Width" type="number" value={camW} onChange={e => { const v = parseInt(e.target.value, 10) || 0; setCamW(v) }} />
          <TextField size="small" label="Cam Height" type="number" value={camH} onChange={e => { const v = parseInt(e.target.value, 10) || 0; setCamH(v) }} />
          <TextField size="small" label="Cam Downsample" type="number" value={camDS} onChange={e => { const v = parseInt(e.target.value, 10) || 0; setCamDS(v) }} />
        </Box>
        <Button variant="contained" fullWidth onClick={apply}>Apply Configuration</Button>
      </Stack>
    </Paper>
  )
}
