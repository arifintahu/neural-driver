import { useEffect, useReducer, useRef, useState } from 'react'
import type { Drive } from '../core/drive'
import type { RouteSpec } from '../core/route'
import { createGame, type Game } from '../game/game'
import { createBestDrives } from './bestDrives'
import { Hud } from './Hud'
import { NoGraphics } from './NoGraphics'
import { PauseMenu } from './PauseMenu'
import { Results } from './Results'
import { StartScreen } from './StartScreen'

const coastRoad = (seed: number): RouteSpec => ({ type: 'coast', seed, weather: 'clear', obstacles: 'some' })
const FIRST_ROAD = coastRoad(3)
const newRoad = () => coastRoad(Math.floor(Math.random() * 1e6))

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [game, setGame] = useState<Game | null>(null)
  const [failed, setFailed] = useState(false)
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  const bestDrives = useRef(createBestDrives())
  const finished = useRef<{ drive: Drive; best: number[] | null } | null>(null)

  useEffect(() => {
    let created: Game
    try {
      created = createGame(canvas.current!, FIRST_ROAD)
    } catch (error) {
      console.error(error)
      setFailed(true)
      return
    }
    const stop = created.subscribe(() => {
      const drive = created.drive()
      if (created.phase() === 'finished' && finished.current?.drive !== drive) {
        finished.current = { drive, best: bestDrives.current.add(drive.route.spec.seed, drive.sections) }
      }
      refresh()
    })
    setGame(created)
    return () => {
      stop()
      created.dispose()
    }
  }, [])

  return (
    <>
      <canvas ref={canvas} className="world" aria-hidden="true" />
      {failed ? <NoGraphics lost={false} /> : game && screen(game)}
    </>
  )

  function screen(game: Game) {
    const help = { help: game.drive().help, onHelp: game.setHelp }
    switch (game.phase()) {
      case 'start':
        return (
          <StartScreen {...help} onDrive={() => game.start(game.drive().route.spec)} onNewRoad={() => game.show(newRoad())} />
        )
      case 'driving':
        return <Hud game={game} />
      case 'paused':
        return <PauseMenu {...help} onResume={game.resume} onRestart={game.restart} onLeave={game.leave} />
      case 'finished':
        return finished.current && (
          <Results {...finished.current} onAgain={game.restart} onNewRoad={() => game.start(newRoad())} />
        )
      case 'graphicsLost':
        return <NoGraphics lost />
    }
  }
}
