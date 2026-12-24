import { useMemo } from 'react'
import { drawnStations, type Route } from '../core/route'

const MAP = { width: 268, height: 148, edge: 26 }

/** `i` is the car's place on the route. The last dot is drawn on top. */
export type MapDot = { i: number; who: 'you' | 'ai' }

export function RouteMap({ route, dots, label }: { route: Route; dots: MapDot[]; label: string }) {
  const map = useMemo(() => fitMap(route), [route])
  return (
    <svg className="map" viewBox={`0 0 ${MAP.width} ${MAP.height}`} role="img" aria-label={label}>
      <polyline points={map.line} fill="none" stroke="#5d6b77" strokeWidth="8" strokeLinejoin="round" strokeLinecap="round" />
      <polyline points={map.line} fill="none" stroke="#fff" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
      {dots.map(({ i, who }, k) => {
        const [x, y] = map.at(i)
        return <circle key={k} cx={x} cy={y} r="8" fill={`var(--${who})`} stroke="#fff" strokeWidth="3" />
      })}
    </svg>
  )
}

/** A circuit shows one lap. Other roads run from left to right, and on the coast the sea side is at the bottom. */
function fitMap(route: Route) {
  const along = Array.from(route.z), across = Array.from(route.x, x => -x)
  const minA = Math.min(...along), maxA = Math.max(...along), minC = Math.min(...across), maxC = Math.max(...across)
  const scale = Math.min((MAP.width - MAP.edge * 2) / (maxA - minA), (MAP.height - MAP.edge * 2) / (maxC - minC))
  const at = (i: number) => [
    MAP.width / 2 + (along[i] - (minA + maxA) / 2) * scale,
    MAP.height / 2 + (across[i] - (minC + maxC) / 2) * scale
  ]
  const line = along.map((_, i) => i).filter(i => i % 10 === 0 && i < drawnStations(route)).map(i => at(i).map(v => v.toFixed(1)).join(',')).join(' ')
  return { at, line }
}
