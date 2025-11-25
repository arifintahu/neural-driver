import React, { useState } from 'react'
import { Tabs, Tab, Box } from '@mui/material'
import { NNEditorReact } from './NNEditorReact'
import { TrainingControlsReact } from './TrainingControlsReact'
import { SensorsPanelReact } from './SensorsPanelReact'
import { ScenarioParamsReact } from './ScenarioParamsReact'
import { PresetsPanelReact } from './PresetsPanelReact'
import { ControlsPanelReact } from './ControlsPanelReact'
import { Simulation } from '../sim/Simulation'

export function SideTabsReact({ sim, onRewardUpdate }: { sim: Simulation | null, onRewardUpdate: (r: number) => void }) {
  const [tab, setTab] = useState(0)
  return (
    <Box>
      <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons allowScrollButtonsMobile>
        <Tab label="NN" />
        <Tab label="Training" />
        <Tab label="Sensors" />
        <Tab label="Scenario" />
        <Tab label="Controls" />
        <Tab label="Presets" />
      </Tabs>
      <Box sx={{ mt: 2 }}>
        {tab === 0 && <NNEditorReact />}
        {tab === 1 && <TrainingControlsReact sim={sim} onRewardUpdate={onRewardUpdate} />}
        {tab === 2 && <SensorsPanelReact sim={sim} />}
        {tab === 3 && <ScenarioParamsReact sim={sim} />}
        {tab === 4 && <ControlsPanelReact sim={sim} />}
        {tab === 5 && <PresetsPanelReact />}
      </Box>
    </Box>
  )
}
