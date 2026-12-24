import { useEffect, useReducer, useRef, useState } from 'react'
import type { CarId } from '../core/cars'
import { totalTime, type Drive } from '../core/drive'
import type { RouteSpec } from '../core/route'
import { bestKey, FIRST_CHOICE, withRoute, type Choice } from '../game/choice'
import { createCoach, type Coach } from '../game/coach'
import { createGame, type Drivers, type Game } from '../game/game'
import { loadReadyMades } from '../game/readyMade'
import { openStorage, type Storage } from '../game/storage'
import { createPracticeClient } from '../practice/client'
import { createBestDrifts, createBestDrives } from './bestDrives'
import { Brain } from './Brain'
import { Drivers as DriversScreen } from './Drivers'
import { raceChoice } from './driversModel'
import { Garage } from './Garage'
import { Hud } from './Hud'
import { answerTo, pageOf, PLAY } from './navigation'
import { NoGraphics } from './NoGraphics'
import { PauseMenu } from './PauseMenu'
import { Practice } from './Practice'
import { Results } from './Results'
import { Routes } from './Routes'
import { SensorScreen } from './SensorScreen'
import { SoundSetting } from './SoundSwitch'
import type { Page } from './TopBar'

const newSeed = () => 1000 + Math.floor(Math.random() * 9000)
const pageNow = () => pageOf(location.hash)

type Parts = { game: Game; coach: Coach; storage: Storage; firstVisit: boolean }

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  /** Null until the saved AI has been read. */
  const [parts, setParts] = useState<Parts | null>(null)
  const [failed, setFailed] = useState(false)
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  const finished = useRef<{ drive: Drive; best: number[] | null; bestDrift: number | null } | null>(null)
  /** What the menus show. The game gets it when the player starts. */
  const [choice, setChoice] = useState(FIRST_CHOICE)
  const [page, setPage] = useState(pageNow)
  const [building, setBuilding] = useState(false)

  useEffect(() => {
    const onHash = () => {
      const answer = answerTo(location.hash, parts?.game.phase() ?? 'start')
      if (answer === 'stay') return
      if (answer === 'pause') {
        parts!.game.pause()
        return history.forward()
      }
      if (location.hash === PLAY) history.replaceState(null, '', '#routes')
      setPage(pageNow())
      if (answer === 'leave') parts!.game.leave()
    }
    onHash()
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [parts])

  const phase = parts?.game.phase(), upright = useMedia('(pointer: coarse) and (orientation: portrait) and (max-width: 600px)')
  useEffect(() => { if (upright && phase === 'driving') parts?.game.pause() }, [parts, phase, upright])
  useEffect(() => { parts?.game.setVisible(page === 'garage' || page === 'sensors') }, [parts, page])
  useEffect(() => {
    if (phase === 'start') parts?.game.showSensors(page === 'sensors' ? choice.sensors : null)
  }, [parts, page, phase, choice.sensors])

  useEffect(() => {
    let game: Game | null = null, closed = false
    const client = createPracticeClient()
    void connect()
    return () => {
      closed = true
      client.stop()
      game?.dispose()
    }

    async function connect() {
      const storage = await openStorage(), loaded = await storage.load()
      if (closed) return
      const first = loaded.choice ?? FIRST_CHOICE
      try {
        game = createGame(canvas.current!, first)
      } catch (error) {
        console.error(error)
        return setFailed(true)
      }
      const g = game, coach = createCoach({ loaded, storage, client })
      const bestDrives = createBestDrives(loaded.best, best => { void storage.saveBest(best) })
      const bestDrifts = createBestDrifts(loaded.drift, best => { void storage.saveDrift(best) })
      g.setHelp(loaded.help)
      g.setSound(loaded.sound)
      g.setCockpit(loaded.cockpit)
      let { sound, cockpit } = loaded

      let last: Drivers | null = null
      coach.subscribe(() => {
        const drivers = coach.drivers(g.choice())
        if (drivers.mine !== last?.mine || drivers.readyMade !== last.readyMade) g.setDrivers(drivers)
        last = drivers
        refresh()
      })
      client.onMessage(m => { if (m.kind === 'cars') g.showPractice(m) })
      g.subscribe(() => {
        const drive = g.drive(), phase = g.phase()
        if (phase === 'finished' && finished.current?.drive !== drive) {
          const own = g.drivenBy() === 'you', ghost = g.ghost(), key = bestKey(g.choice())
          finished.current = {
            drive, best: own ? bestDrives.add(key, drive.sections) : null, bestDrift: own ? bestDrifts.add(key, g.drift().total) : null
          }
          if (g.rival() === 'mine' && ghost?.status === 'finished' && totalTime(ghost) < totalTime(drive)) coach.lostRace()
        }
        if (phase !== 'practice' && phase !== 'graphicsLost') coach.stop()
        if (g.sound() !== sound) void storage.saveSound(sound = g.sound())
        if (g.cockpit() !== cockpit) void storage.saveCockpit(cockpit = g.cockpit())
        refresh()
      })
      setChoice(first)
      setParts({ game: g, coach, storage, firstVisit: loaded.choice === null })
      void loadReadyMades().then(coach.setReadyMades)
    }
  }, [])

  return (
    <>
      <canvas ref={canvas} className="world" aria-hidden="true" />
      {failed ? <NoGraphics lost={false} /> : parts && (
        <SoundSetting.Provider value={{ on: parts.game.sound(), onChange: parts.game.setSound }}>
          {building ? <Building /> : screen(parts)}
        </SoundSetting.Provider>
      )}
    </>
  )

  function screen({ game, coach, storage, firstVisit }: Parts) {
    const help = {
      help: game.drive().help,
      onHelp(on: boolean) {
        game.setHelp(on)
        void storage.saveHelp(on)
      }
    }
    const pick = (next: Choice) => {
      setChoice(next)
      coach.select(next.route.type)
      void storage.saveChoice(next)
    }
    const pickCar = (car: CarId) => {
      pick({ ...choice, car })
      game.show({ ...game.choice(), car })
    }
    const pickRoute = (part: Partial<RouteSpec>) => pick(withRoute(choice, part))
    /** Building a road stops the page for a moment, so the message has to be on the screen before that. */
    const begin = (run: (c: Choice) => void, c = choice) => {
      setBuilding(true)
      setTimeout(() => {
        pick(c)
        game.setDrivers(coach.drivers(c))
        run(c)
        // Leaving the drive leads to the routes, wherever it was started.
        if (page !== 'routes') history.replaceState(null, '', '#routes')
        location.hash = PLAY
        setBuilding(false)
      }, 50)
    }
    const drive = () => begin(c => game.start(c)), watch = () => begin(game.watch)
    const practise = () => begin(c => {
      game.practise(c)
      coach.practise(c)
    })
    const leaveTo = (next: Page) => {
      setPage(next)
      game.leave()
      // The routes come right before the drive in the browser's history.
      if (next === 'routes') history.back()
      else history.replaceState(null, '', '#garage')
    }
    const changeRoute = () => leaveTo('routes')

    switch (phase!) {
      case 'start':
        if (page === 'sensors') {
          return (
            <SensorScreen
              sensors={choice.sensors} onChange={sensors => pick({ ...choice, sensors })} problem={coach.problem()}
              onPractise={coach.canPractise() ? practise : null}
            />
          )
        }
        if (page === 'brain') {
          // The AI for the chosen road, or the one that has learned something.
          const student = coach.student().bestExam ? coach.student() : coach.latest() ?? coach.student()
          return <Brain key={student.route} student={student} choice={choice} />
        }
        if (page === 'drivers') {
          return (
            <DriversScreen
              coach={coach} type={choice.route.type} onPractise={practise}
              onRace={type => begin(c => game.start(c, 'readyMade'), raceChoice(choice, type))}
            />
          )
        }
        return page === 'garage'
          ? (
            <Garage
              car={choice.car} onCar={pickCar} coach={coach} {...help} firstVisit={firstVisit} used={game.lastUsed()}
              night={game.choice().route.weather === 'night'}
            />
          )
          : (
            <Routes
              choice={choice} coach={coach} onChange={pickRoute} onNewLayout={() => pickRoute({ seed: newSeed() })}
              onDrive={drive} onWatch={watch} onPractise={practise}
            />
          )
      case 'driving':
        return <Hud game={game} />
      case 'paused':
        return (
          <PauseMenu
            {...help} upright={upright} onResume={game.resume}
            onPutBack={game.lastUsed() !== 'keys' && game.drive().status === 'driving' ? game.putBack : null} onRestart={game.restart} onChangeRoute={changeRoute} onLeave={() => leaveTo('garage')}
          />
        )
      case 'finished':
        return finished.current && (
          <Results
            game={game} best={finished.current.best} bestDrift={finished.current.bestDrift} problem={coach.problem()}
            onTeach={() => {
              const taught = game.taught()
              if (!taught || typeof taught === 'string') return
              begin(c => {
                game.practise(c)
                coach.teach(taught.recording, c)
              })
            }}
            onDrive={drive} onAgain={game.restart} onChangeRoute={changeRoute}
            onNewRoad={() => begin(c => game.start(c), { ...choice, route: { ...choice.route, seed: newSeed() } })}
          />
        )
      case 'practice':
        return (
          <Practice
            game={game} coach={coach} onWatch={watch} onDrive={drive} onRetry={() => coach.practise(choice)} onChangeRoute={changeRoute}
          />
        )
      case 'graphicsLost':
        return <NoGraphics lost />
    }
  }
}

function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const media = window.matchMedia(query), update = () => setMatches(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [query])
  return matches
}

function Building() {
  return <main className="veil solid" role="status"><h1>Building the road</h1></main>
}
