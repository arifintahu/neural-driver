import { nextWarning, PENALTY, totalTime, type Drive } from '../core/drive'
import type { ObstacleGroup } from '../core/obstacles'
import { clamp } from '../core/math'
import { LAPS } from '../core/circuit'
import type { RouteType } from '../core/route'
import { formatTime } from './format'

export type Notice = { title: string; detail: string }
export type HudModel = {
  route: string
  /** Only on a circuit. */
  lap: string | null
  time: string
  speed: number
  progress: number
  clean: boolean
  notice: Notice | null
}

export const ROUTE_NAMES: Record<RouteType, string> = {
  coast: 'Coast road', circuit: 'Grand Prix circuit', forest: 'Forest trail', snow: 'Snow pass'
}

const PUT_BACK_FOR = 2

export function hudModel(d: Drive, aiStuck = false): HudModel {
  const { route } = d, lap = route.lap && clamp(Math.floor((d.place.s - route.startS) / route.lap) + 1, 1, LAPS)
  return {
    route: ROUTE_NAMES[route.spec.type],
    lap: lap ? `Lap ${lap} of ${LAPS}` : null,
    time: formatTime(totalTime(d)),
    speed: Math.round(Math.abs(d.car.u) * 3.6),
    progress: clamp((d.place.s - d.route.startS) / (d.route.finishS - d.route.startS), 0, 1),
    clean: isCleanSoFar(d),
    notice: aiStuck ? { title: 'Your AI is stuck here', detail: 'Press T to take the wheel.' } : notice(d)
  }
}

export const isCleanSoFar = (d: Drive) => !d.swapped && d.penalty === 0 && d.stepsOnRoad >= 0.98 * d.steps

const AHEAD: Record<ObstacleGroup['kind'], string> = {
  cones: 'Cones', roadworks: 'Roadworks', rocks: 'Rocks', log: 'Fallen log', drift: 'Snowdrift'
}

function notice(d: Drive): Notice | null {
  const last = d.events[d.events.length - 1]
  // An event holds the total time from just before its own penalty was added.
  if (last && last.kind !== 'finish' && totalTime(d) - PENALTY - last.time < PUT_BACK_FOR) {
    return { title: 'Back on the road', detail: `${PENALTY} seconds added` }
  }
  if (d.wrongWay) return { title: 'Wrong way', detail: 'Turn around' }
  const ahead = nextWarning(d)
  if (!ahead) return null
  const name = AHEAD[ahead.kind], metres = Math.round(ahead.distance / 10) * 10
  return { title: metres > 0 ? `${name}, ${metres} m` : name, detail: 'Keep left' }
}
