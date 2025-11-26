import React, { useEffect, useState } from 'react'
import { Paper, Typography, Stack, FormControlLabel, Switch, Slider, Box } from '@mui/material'
import { Simulation } from '../sim/Simulation'

export function ControlsPanelReact({ sim }: { sim: Simulation | null }) {
  const [showLidar, setShowLidar] = useState(true)
  const [showUltra, setShowUltra] = useState(true)
  const [showCamera, setShowCamera] = useState(true)
  const [manual, setManual] = useState(false)
  const [auto, setAuto] = useState(true)
  const [targetSpeed, setTargetSpeed] = useState(200)
  const keysRef = React.useRef<Record<string, boolean>>({})
  const throttleUntilRef = React.useRef(0)
  const brakeUntilRef = React.useRef(0)
  useEffect(() => {
    if (!sim) return
    sim.setOverlayVisibility({ lidar: showLidar, ultrasonic: showUltra, camera: showCamera })
  }, [sim, showLidar, showUltra, showCamera])

  useEffect(() => {
    if (!sim) return
    sim.setAutoDriveEnabled(auto)
  }, [sim, auto])

  useEffect(() => {
    if (!sim) return
      ; (sim as any).setTargetSpeed?.(targetSpeed)
  }, [sim, targetSpeed])

  useEffect(() => {
    if (!sim || !manual) return
    sim.setManualEnabled(true)
    sim.setAutoDriveEnabled(false)
    const canvas = document.getElementById('simCanvas') as HTMLCanvasElement | null
    if (canvas) { try { (document.activeElement as HTMLElement | null)?.blur() } catch { } canvas.focus() }
    const setKey = (e: KeyboardEvent, val: boolean) => {
      const k = e.code || e.key
      if (k === 'ArrowLeft' || k === 'Left' || k === 'KeyA' || k === 'a' || k === 'A') keysRef.current['ArrowLeft'] = val
      else if (k === 'ArrowRight' || k === 'Right' || k === 'KeyD' || k === 'd' || k === 'D') keysRef.current['ArrowRight'] = val
      else if (k === 'ArrowUp' || k === 'Up' || k === 'KeyW' || k === 'w' || k === 'W') {
        keysRef.current['ArrowUp'] = val
        if (val) throttleUntilRef.current = Date.now() + 120
        e.preventDefault()
      }
      else if (k === 'ArrowDown' || k === 'Down' || k === 'KeyS' || k === 's' || k === 'S' || k === 'Space') {
        keysRef.current['ArrowDown'] = val
        if (val) brakeUntilRef.current = Date.now() + 120
        e.preventDefault()
      }
    }
    const onDown = (e: KeyboardEvent) => { setKey(e, true); const k = e.code || e.key; if (k === 'ArrowUp' || k === 'Up' || k === 'KeyW' || k === 'w' || k === 'W') console.log('key', 'throttle', 'down') }
    const onUp = (e: KeyboardEvent) => { setKey(e, false); const k = e.code || e.key; if (k === 'ArrowUp' || k === 'Up' || k === 'KeyW' || k === 'w' || k === 'W') console.log('key', 'throttle', 'up') }
    const loop = () => {
      const steer = (keysRef.current['ArrowLeft'] ? -1 : 0) + (keysRef.current['ArrowRight'] ? 1 : 0)
      const now = Date.now()
      const throttle = (keysRef.current['ArrowUp'] || now < throttleUntilRef.current) ? 1 : 0
      const brake = (keysRef.current['ArrowDown'] || now < brakeUntilRef.current) ? 1 : 0
      sim.applyManualControl({ steer, throttle, brake })
      const v = sim.getWorld().vehicles[0]
      const spd = Math.hypot(v.vx, v.vy)
      if (throttle || brake) {
        console.log('manual', { throttle, brake, steer, x: Number(v.x.toFixed(2)), y: Number(v.y.toFixed(2)), speed: Number(spd.toFixed(2)) })
      }
      if (manual) requestAnimationFrame(loop)
    }
    window.addEventListener('keydown', onDown, { capture: true })
    window.addEventListener('keyup', onUp, { capture: true })
    document.addEventListener('keydown', onDown, { capture: true })
    document.addEventListener('keyup', onUp, { capture: true })
    canvas?.addEventListener('keydown', onDown, { capture: true })
    canvas?.addEventListener('keyup', onUp, { capture: true })
    loop()
    return () => {
      window.removeEventListener('keydown', onDown, { capture: true } as any)
      window.removeEventListener('keyup', onUp, { capture: true } as any)
      document.removeEventListener('keydown', onDown, { capture: true } as any)
      document.removeEventListener('keyup', onUp, { capture: true } as any)
      canvas?.removeEventListener('keydown', onDown, { capture: true } as any)
      canvas?.removeEventListener('keyup', onUp, { capture: true } as any)
      sim.setManualEnabled(false)
      sim.setAutoDriveEnabled(true)
    }
  }, [sim, manual])

  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="subtitle1" gutterBottom>Controls Configuration</Typography>
      <Stack spacing={2}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          <FormControlLabel control={<Switch checked={showLidar} onChange={e => setShowLidar(e.target.checked)} />} label="Show LIDAR" />
          <FormControlLabel control={<Switch checked={showUltra} onChange={e => setShowUltra(e.target.checked)} />} label="Show Ultrasonic" />
          <FormControlLabel control={<Switch checked={showCamera} onChange={e => setShowCamera(e.target.checked)} />} label="Show Camera" />
          <FormControlLabel control={<Switch checked={auto} onChange={e => setAuto(e.target.checked)} />} label="Auto Drive" />
          <FormControlLabel control={<Switch checked={manual} onChange={e => setManual(e.target.checked)} />} label="Manual Drive (Arrows)" />
        </Box>
        <Box>
          <Typography variant="caption" gutterBottom>Target Speed: {targetSpeed}</Typography>
          <Slider
            value={targetSpeed}
            min={50}
            max={500}
            step={10}
            onChange={(_, v) => setTargetSpeed(v as number)}
            valueLabelDisplay="auto"
          />
        </Box>
      </Stack>
    </Paper>
  )
}
