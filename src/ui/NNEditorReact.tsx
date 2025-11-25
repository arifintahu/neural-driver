import React, { useState } from 'react'
import { Box, Button, FormControl, InputLabel, Select, MenuItem, TextField, Stack, Chip } from '@mui/material'
import { Network, LayerSpec } from '../ai/nn/Network'

export function NNEditorReact() {
  const [specs, setSpecs] = useState<LayerSpec[]>(() => {
    try { const s = localStorage.getItem('nn-specs'); return s ? JSON.parse(s) : [] } catch { return [] }
  })
  const [size, setSize] = useState(32)
  const [act, setAct] = useState<'relu' | 'tanh' | 'sigmoid' | 'linear'>('relu')

  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ mb: 1, flexWrap: 'wrap' }}>
        {specs.map((s, i) => <Chip key={i} label={`Dense ${s.out} ${s.activation}`} />)}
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
        <Button variant="contained" onClick={() => setSpecs(prev => { const spec: LayerSpec = { type: 'dense', out: size, activation: act }; const next = [...prev, spec]; localStorage.setItem('nn-specs', JSON.stringify(next)); return next })}>Add Layer</Button>
      </Stack>
      <script id="nn-specs" type="application/json">{JSON.stringify(specs)}</script>
    </Box>
  )
}
