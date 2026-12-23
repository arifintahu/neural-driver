import { useEffect, useReducer, useRef, useState } from 'react'
import { totalTime, type Drive } from '../core/drive'
import type { RouteSpec } from '../core/route'
import { bestKey, type Choice } from '../game/choice'
import { createCoach, type Coach } from '../game/coach'
import { createGame, type Game } from '../game/game'
import { loadReadyMade } from '../game/readyMade'
import { openStorage, type Storage } from '../game/storage'
import { createPracticeClient } from '../practice/client'
import { createBestDrives } from './bestDrives'
import { Hud } from './Hud'
import { NoGraphics } from './NoGraphics'
import { PauseMenu } from './PauseMenu'
import { Practice } from './Practice'
import { Results } from './Results'
import { StartScreen } from './StartScreen'

const coastRoad = (seed: number): RouteSpec => ({ type: 'coast', seed, weather: 'clear', obstacles: 'some' })
const FIRST_ROAD = coastRoad(3)
/** Until there is a garage. */
const withCrossover = (route: RouteSpec): Choice => ({ car: 'crossover', route })
const newRoad = () => coastRoad(Math.floor(Math.random() * 1e6))

type Parts = { game: Game; coach: Coach; storage: Storage }

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  /** Null until the saved AI has been read. */
  const [parts, setParts] = useState<Parts | null>(null)
  const [failed, setFailed] = useState(false)
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  const finished = useRef<{ drive: Drive; best: number[] | null } | null>(null)

  useEffect(() => {
    let game: Game, closed = false
    try {
      game = createGame(canvas.current!, withCrossover(FIRST_ROAD))
    } catch (error) {
      console.error(error)
      setFailed(true)
      return
    }
    const client = createPracticeClient()
    void connect()
    return () => {
      closed = true
      client.stop()
      game.dispose()
    }

    async function connect() {
      const storage = await openStorage(), loaded = await storage.load()
      if (closed) return
      const coach = createCoach({ loaded, storage, client })
      const bestDrives = createBestDrives(loaded.best, best => { void storage.saveBest(best) })
      game.setHelp(loaded.help)
      game.setDrivers(coach.drivers(withCrossover(game.choice().route)))

      let { mine, readyMade } = coach.drivers(withCrossover(game.choice().route))
      coach.subscribe(() => {
        const drivers = coach.drivers(withCrossover(game.choice().route))
        if (drivers.mine !== mine || drivers.readyMade !== readyMade) game.setDrivers(drivers)
        mine = drivers.mine
        readyMade = drivers.readyMade
        refresh()
      })
      client.onMessage(m => { if (m.kind === 'cars') game.showPractice(m) })
      game.subscribe(() => {
        const drive = game.drive(), phase = game.phase()
        if (phase === 'finished' && finished.current?.drive !== drive) {
          const own = game.drivenBy() === 'you', ghost = game.ghost()
          finished.current = { drive, best: own ? bestDrives.add(bestKey(withCrossover(drive.route.spec)), drive.sections) : null }
          if (game.rival() === 'mine' && ghost?.status === 'finished' && totalTime(ghost) < totalTime(drive)) coach.lostRace()
        }
        if (phase !== 'practice' && phase !== 'graphicsLost') coach.stop()
        refresh()
      })
      setParts({ game, coach, storage })
      void loadReadyMade().then(coach.setReadyMade)
    }
  }, [])

  return (
    <>
      <canvas ref={canvas} className="world" aria-hidden="true" />
      {failed ? <NoGraphics lost={false} /> : parts && screen(parts)}
    </>
  )

  function screen({ game, coach, storage }: Parts) {
    const road = game.choice().route
    const help = {
      help: game.drive().help,
      onHelp(on: boolean) {
        game.setHelp(on)
        void storage.saveHelp(on)
      }
    }
    const drive = () => game.start(withCrossover(road)), watch = () => game.watch(withCrossover(road))
    const practise = () => {
      game.practise(withCrossover(road))
      coach.practise(withCrossover(road))
    }
    switch (game.phase()) {
      case 'start':
        return (
          <StartScreen
            {...help} coach={coach} onDrive={drive} onNewRoad={() => game.show(withCrossover(newRoad()))} onWatch={watch} onPractise={practise}
          />
        )
      case 'driving':
        return <Hud game={game} />
      case 'paused':
        return <PauseMenu {...help} onResume={game.resume} onRestart={game.restart} onLeave={game.leave} />
      case 'finished':
        return finished.current && (
          <Results
            game={game} best={finished.current.best} problem={coach.problem()}
            onTeach={() => {
              const taught = game.taught()
              if (!taught || typeof taught === 'string') return
              game.practise(withCrossover(road))
              coach.teach(taught.recording, withCrossover(road))
            }}
            onDrive={drive} onAgain={game.restart} onNewRoad={() => game.start(withCrossover(newRoad()))}
          />
        )
      case 'practice':
        return <Practice game={game} coach={coach} onWatch={watch} onDrive={drive} onRetry={() => coach.practise(withCrossover(road))} />
      case 'graphicsLost':
        return <NoGraphics lost />
    }
  }
}
