import React from 'react'
import { createRoot } from 'react-dom/client'
import { ThemeRoot } from './ui/ThemeRoot'

const rootEl = document.getElementById('root') as HTMLElement
createRoot(rootEl).render(<ThemeRoot />)
