/// <reference types="vite/client" />
import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import './ui/styles.css'

const rootEl = document.getElementById('root') as HTMLElement
createRoot(rootEl).render(<App />)
