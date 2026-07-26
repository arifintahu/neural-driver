import React, { useState } from 'react'
import { Box, Button, FormControl, InputLabel, Select, MenuItem, TextField, Stack, Chip, Typography } from '@mui/material'
import { Network, LayerSpec } from '../ai/nn/Network'

export function NNEditorReact() {
  const [specs, setSpecs] = useState<LayerSpec[]>(() => {
    try {
      const s = localStorage.getItem('nn-specs')
      if (s) {
        const parsed = JSON.parse(s)
        if (parsed.length > 0) return parsed
      }
      // Default network: 32 ReLU -> 16 ReLU -> 3 linear (steer, throttle, brake)
      const defaultSpecs: LayerSpec[] = [
        { type: 'dense', out: 32, activation: 'relu' },
        { type: 'dense', out: 16, activation: 'relu' },
        { type: 'dense', out: 3, activation: 'linear' }
      ]
      localStorage.setItem('nn-specs', JSON.stringify(defaultSpecs))
      return defaultSpecs
    } catch {
      const defaultSpecs: LayerSpec[] = [
        { type: 'dense', out: 32, activation: 'relu' },
        { type: 'dense', out: 16, activation: 'relu' },
        { type: 'dense', out: 3, activation: 'linear' }
      ]
      return defaultSpecs
    }
  })
  const [size, setSize] = useState(32)
  const [act, setAct] = useState<'relu' | 'tanh' | 'sigmoid' | 'linear'>('relu')

  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ mb: 1, flexWrap: 'wrap' }}>
        {specs.length === 0 ? (
          <Typography variant="caption" color="text.secondary">No layers - using default network</Typography>
        ) : (
          specs.map((s, i) => <Chip key={i} label={`Dense ${s.out} ${s.activation}`} onDelete={() => setSpecs(prev => { const next = prev.filter((_, idx) => idx !== i); localStorage.setItem('nn-specs', JSON.stringify(next)); return next })} />)
        )}
      </Stack>
      <Stack direction="row" spacing={1}>
        <TextField size="small" type="number" label="Units" value={size} onChange={e => setSize(parseInt(e.target.value, 10) || 0)} />
        <FormControl size="small" sx={{ minWidth: 140 }}>
          <InputLabel id="act-label">Activation</InputLabel>
          <Select labelId="act-label" value={act} label="Activation" onChange={e => setAct(e.target.value as any)}>
            <MenuItem value={'relu'}>ReLU</MenuItem>
            <MenuItem value={'tanh'}>tanh</MenuItem>
            <MenuItem value={'sigmoid'}>sigmoid</MenuItem>
            <MenuItem value={'linear'}>linear</MenuItem>
          </Select>
        </FormControl>
        <Button variant="contained" size="small" onClick={() => setSpecs(prev => { const spec: LayerSpec = { type: 'dense', out: size, activation: act }; const next = [...prev, spec]; localStorage.setItem('nn-specs', JSON.stringify(next)); return next })}>Add Layer</Button>
        {specs.length > 0 && <Button variant="outlined" size="small" color="error" onClick={() => { setSpecs([]); localStorage.removeItem('nn-specs') }}>Clear All</Button>}
      </Stack>
      <script id="nn-specs" type="application/json">{JSON.stringify(specs)}</script>
    </Box>
  )
}
