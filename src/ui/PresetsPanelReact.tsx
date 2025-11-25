import React, { useEffect, useState } from 'react'
import { Paper, Typography, Stack, TextField, Button, MenuItem, Select, FormControl, InputLabel } from '@mui/material'
import { savePreset, listPresets, loadPreset, exportPreset, importPreset, applyPreset } from '../io/presetsIO'

export function PresetsPanelReact() {
  const [name, setName] = useState('default')
  const [presets, setPresets] = useState<string[]>([])
  const [selected, setSelected] = useState('')
  useEffect(() => { setPresets(listPresets()) }, [])
  const onSave = () => { savePreset(name); setPresets(listPresets()) }
  const dispatchApply = () => { window.dispatchEvent(new Event('apply-sensors')); window.dispatchEvent(new Event('apply-scenario')) }
  const onLoad = () => { const p = loadPreset(selected); if (p) { applyPreset(p); dispatchApply() } }
  const onExport = () => { if (selected) exportPreset(selected) }
  const onImport = async (f: File) => { await importPreset(f); setPresets(listPresets()) }
  return (
    <Paper sx={{ p: 2, mb: 2 }}>
      <Typography variant="subtitle1">Presets</Typography>
      <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: 'wrap' }}>
        <TextField size="small" label="Name" value={name} onChange={e => setName(e.target.value)} />
        <Button variant="contained" onClick={onSave}>Save Current</Button>
        <FormControl size="small" sx={{ minWidth: 160 }}>
          <InputLabel id="preset-label">Select</InputLabel>
          <Select labelId="preset-label" value={selected} label="Select" onChange={e => setSelected(e.target.value)}>
            {presets.map(p => <MenuItem key={p} value={p}>{p}</MenuItem>)}
          </Select>
        </FormControl>
        <Button variant="outlined" onClick={onLoad}>Load</Button>
        <Button variant="outlined" onClick={dispatchApply}>Apply Preset</Button>
        <Button variant="outlined" onClick={onExport}>Export</Button>
        <Button variant="outlined" component="label">Import<input hidden type="file" accept="application/json" onChange={e => { const f = e.target.files?.[0]; if (f) onImport(f) }} /></Button>
      </Stack>
    </Paper>
  )
}
