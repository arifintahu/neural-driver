import { useEffect, useRef } from 'react'
import { createGame } from '../game/game'

/** Temporary: the game without screens. */
export function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const spec = { type: 'coast', seed: 3, weather: 'clear', obstacles: 'some' } as const
    const game = createGame(canvas.current!, spec)
    return () => game.dispose()
  }, [])
  return <canvas ref={canvas} style={{ position: 'fixed', inset: 0, width: '100%', height: '100%' }} />
}
