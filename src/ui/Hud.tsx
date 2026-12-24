import { useEffect, useRef } from 'react'
import type { Input } from '../core/vehicle'
import type { Game } from '../game/game'
import { formatPoints } from './format'
import { hudModel } from './hudModel'
import { aiDoing, gapModel } from './raceModel'
import { RouteMap } from './RouteMap'
import { SensorViews } from './SensorViews'
import { SHOW_SPEED, SpeedCard } from './SpeedCard'
import { TouchControls } from './TouchControls'

export function Hud({ game }: { game: Game }) {
  const drive = game.drive(), { clean, notice, route, lap } = hudModel(drive, game.aiStuck())
  const touch = game.lastUsed() === 'touch', pilot = game.pilot(), ghost = game.ghost(), gap = gapModel(game.gap(), game.rival())
  const drift = game.drift()
  const time = useRef<HTMLElement>(null), speed = useRef<HTMLElement>(null)

  // Time and speed change on every frame, so they skip React.
  useEffect(() => {
    let id = 0
    const write = () => {
      const model = hudModel(game.drive())
      if (time.current) time.current.textContent = model.time
      if (speed.current) speed.current.textContent = String(model.speed)
      id = requestAnimationFrame(write)
    }
    write()
    return () => cancelAnimationFrame(id)
  }, [game])

  return (
    <div className={`hud${pilot === 'ai' ? ' watching' : ''}${touch ? ' touch' : ''}`}>
      <div className="hud-left">
        <div className="card time">
          <span>{route}</span>
          <strong ref={time} />
        </div>
        {gap && (
          <div className="card blue">
            <span>{gap.title}</span>
            {gap.detail && <strong>{gap.detail}</strong>}
          </div>
        )}
        {pilot === 'you' && drift.now + drift.total > 0 && (
          <div className="card drift">
            <span>Drift score</span>
            <strong>{formatPoints(drift.total)} {drift.now > 0 && <em>+{formatPoints(drift.now)}</em>}</strong>
          </div>
        )}
        {pilot === 'ai' && <Doing input={drive.applied} />}
        {SHOW_SPEED && <SpeedCard game={game} />}
      </div>

      {notice && (
        <div className="card notice" aria-hidden="true">
          <WarningSign />
          <div>
            <strong>{notice.title}</strong>
            <span>{notice.detail}</span>
          </div>
        </div>
      )}
      {/* Without the distance, so that a screen reader says each notice once. */}
      <p className="visually-hidden" role="status">{notice && `${notice.title.split(',')[0]}. ${notice.detail}.`}</p>

      {pilot === 'ai' && <SensorViews view={game.sensorView()} sensors={game.choice().sensors} onView={game.setSensorView} />}

      <button type="button" className="card pause" aria-label="Pause" onClick={game.pause}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="M8 5v14M16 5v14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </button>

      {/* Like the button below, it must not keep the space bar. */}
      <button
        type="button" className="card view" aria-label={game.cockpit() ? 'View from behind' : 'View from the seat'} title="Change view"
        onClick={e => { e.currentTarget.blur(); game.setCockpit(!game.cockpit()) }}
      >
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 9a2 2 0 0 1 2-2h2.5l1.5-2.5h6L16.5 7H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
          <circle cx="12" cy="12.8" r="3.3" />
        </svg>
      </button>

      <div className="hud-bottom">
        <div className="lap-map">
          {lap && <strong className="card lap">{lap}</strong>}
          <RouteMap
            route={drive.route} label="Map of the road with the cars"
            dots={[...(ghost ? [{ i: ghost.place.i, who: 'ai' as const }] : []), { i: drive.place.i, who: pilot }]}
          />
        </div>
        {clean && (
          <div className="card clean">
            <strong>
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <path d="M5 13l4.5 4.5L19 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Clean drive so far
            </strong>
            <span>You can teach it to your AI when you finish.</span>
          </div>
        )}
      </div>

      {/* Without the blur, the space bar would press this button and not the handbrake. */}
      <button
        type="button" className={`button swap ${pilot === 'ai' ? 'primary' : 'ai'}`}
        onClick={e => { e.currentTarget.blur(); game.swap() }}
      >
        {pilot === 'ai' ? 'Take the wheel' : 'Let AI drive'} {game.lastUsed() === 'keys' && <kbd>T</kbd>}
      </button>

      <div className={pilot === 'ai' ? 'speed ai' : 'speed'}>
        <strong ref={speed} />
        <span>km/h</span>
      </div>

      {touch && pilot === 'you' && <TouchControls touch={game.touch} />}
    </div>
  )
}

function Doing({ input }: { input: Input }) {
  const { steering, pedals, steer, pedal } = aiDoing(input)
  return (
    <div className="card blue doing">
      <strong>What the AI is doing</strong>
      <span>Steering: {steering}</span>
      <Bar value={steer} />
      <span>Pedals: {pedals}</span>
      <Bar value={pedal} />
    </div>
  )
}

/** From the middle to the left or right, for -1 to 1. */
function Bar({ value }: { value: number }) {
  return (
    <div className="bar" aria-hidden="true">
      <i style={{ left: `${50 + Math.min(0, value) * 50}%`, width: `${Math.abs(value) * 50}%` }} />
    </div>
  )
}

function WarningSign() {
  return (
    <svg viewBox="0 0 60 54" width="60" height="54" aria-hidden="true">
      <path d="M30 5 55 49H5Z" fill="#fff" stroke="var(--warn)" strokeWidth="6" strokeLinejoin="round" />
      <path d="M30 20v13" stroke="var(--ink)" strokeWidth="5" strokeLinecap="round" />
      <circle cx="30" cy="41" r="3" fill="var(--ink)" />
    </svg>
  )
}
