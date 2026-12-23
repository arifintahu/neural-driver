import { useEffect, useMemo, useRef } from 'react'
import type { Drive } from '../core/drive'
import type { Route } from '../core/route'
import type { Game } from '../game/game'
import { hudModel } from './hudModel'

export function Hud({ game }: { game: Game }) {
  const drive = game.drive(), { clean, notice } = hudModel(drive)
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
    <div className="hud">
      <div className="card time">
        <span>Coast road</span>
        <strong ref={time} />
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

      <button type="button" className="card pause" aria-label="Pause" onClick={game.pause}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="M8 5v14M16 5v14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      </button>

      <div className="hud-bottom">
        <RouteMap drive={drive} />
        {clean && (
          <div className="card clean">
            <strong>
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <path d="M5 13l4.5 4.5L19 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Clean drive so far
            </strong>
            <span>No crashes and on the road.</span>
          </div>
        )}
      </div>

      <div className="speed">
        <strong ref={speed} />
        <span>km/h</span>
      </div>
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

const MAP = { width: 268, height: 148, edge: 26 }

function RouteMap({ drive }: { drive: Drive }) {
  const { route, place } = drive
  const map = useMemo(() => fitMap(route), [route])
  const [x, y] = map.at(place.i)
  return (
    <svg className="map" viewBox={`0 0 ${MAP.width} ${MAP.height}`} role="img" aria-label="Map of the road with your position">
      <polyline points={map.line} fill="none" stroke="#5d6b77" strokeWidth="8" strokeLinejoin="round" strokeLinecap="round" />
      <polyline points={map.line} fill="none" stroke="#fff" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x} cy={y} r="8" fill="var(--you)" stroke="#fff" strokeWidth="3" />
    </svg>
  )
}

/** The road runs from left to right, and the sea side is at the bottom. */
function fitMap(route: Route) {
  const along = Array.from(route.z), across = Array.from(route.x, x => -x)
  const minA = Math.min(...along), maxA = Math.max(...along), minC = Math.min(...across), maxC = Math.max(...across)
  const scale = Math.min((MAP.width - MAP.edge * 2) / (maxA - minA), (MAP.height - MAP.edge * 2) / (maxC - minC))
  const at = (i: number) => [
    MAP.width / 2 + (along[i] - (minA + maxA) / 2) * scale,
    MAP.height / 2 + (across[i] - (minC + maxC) / 2) * scale
  ]
  const line = along.map((_, i) => i).filter(i => i % 10 === 0).map(i => at(i).map(v => v.toFixed(1)).join(',')).join(' ')
  return { at, line }
}
