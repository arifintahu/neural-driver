import { createRoot } from 'react-dom/client'
import { NeuralDriver } from './ui/nd/NeuralDriver'

const rootEl = document.getElementById('root') as HTMLElement
createRoot(rootEl).render(<NeuralDriver />)
