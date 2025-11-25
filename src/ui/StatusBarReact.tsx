import React, { useEffect, useState } from 'react'
import { Box } from '@mui/material'

export function StatusBarReact() {
  const [algo, setAlgo] = useState('backprop')
  useEffect(() => {
    const cfg = localStorage.getItem('train-cfg')
    if (cfg) try { setAlgo(JSON.parse(cfg).algo || 'backprop') } catch {}
  }, [])
  return (
    <Box sx={{ position: 'fixed', bottom: 0, left: 0, right: 0, py: 0.5, px: 1.5, bgcolor: 'background.paper', borderTop: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
      <div>Algorithm: {algo}</div>
      <div>Use arrow keys for manual control</div>
    </Box>
  )
}
