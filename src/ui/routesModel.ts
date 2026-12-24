import type { Setup } from '../core/practice'
import { hasTraffic, ROUTE_TYPES, type RouteSpec, type RouteType } from '../core/route'
import { sameSensors } from '../core/sensors'
import { canFinish, hasTried, type Student } from '../core/student'
import { setupOf, type Choice } from '../game/choice'
import { formatMinutes, percent } from './format'
import { ROUTE_NAMES, weatherName } from './names'

export type Option<T> = { value: T; name: string; on: boolean }
export type RoutesModel = {
  panels: { type: RouteType; name: string; line: string; facts: string; on: boolean }[]
  weather: Option<RouteSpec['weather']>[]
  obstacles: Option<RouteSpec['obstacles']>[]
  layout: string
  ai: string
  canWatch: boolean
}

const ABOUT: Record<RouteType, [line: string, facts: string]> = {
  coast: ['Fast bends above the sea, with roadworks to dodge.', '5 km, tarmac, best with the crossover'],
  circuit: ['Kerbs, gravel traps and a full grandstand.', '3 laps of 1.5 km, tarmac, best with the track car'],
  forest: ['Loose dirt, rocks and fallen logs under the pines.', '3.5 km, dirt, best with the off-roader'],
  snow: ['Icy ruts and very little grip. Brake twice as early.', '4.5 km, snow and ice, best with the off-roader']
}

/** `student` is the AI for this kind of road. */
export function routesModel(choice: Choice, student: Student): RoutesModel {
  const { type, seed, weather, obstacles } = choice.route
  return {
    panels: ROUTE_TYPES.map(t => ({ type: t, name: ROUTE_NAMES[t], line: ABOUT[t][0], facts: ABOUT[t][1], on: t === type })),
    weather: (['clear', 'rain', 'fog', 'night'] as const).map(value => ({ value, name: weatherName(type, value), on: value === weather })),
    obstacles: ([['none', 'None'], ['some', 'Some'], ['lots', 'Lots'], ['traffic', 'Slow cars']] as const)
      .filter(([value]) => value !== 'traffic' || hasTraffic(type))
      .map(([value, name]) => ({ value, name, on: value === obstacles })),
    layout: `Layout ${seed}`,
    ai: aiLine(student, choice),
    canWatch: student.bestExam !== null
  }
}

function aiLine(s: Student, choice: Choice): string {
  if (!s.bestExam) return 'Your AI has not driven here yet. Drive this road, then teach it.'
  const setup = setupOf(choice)
  if (!hasTried(s, setup)) return `Your AI has not tried ${newTo(s, setup)} yet. Practise once to find out how it does.`
  if (!canFinish(s)) return `Your AI gets ${percent(s.bestExam.score)} of the way.`
  return `Your AI finishes this kind of road in ${formatMinutes(s.bestExam.full!.time)}.`
}

/** What is different from the last test. */
function newTo({ setup: old }: Student, next: Setup): string {
  if (!old) return 'this setup'
  const changed: string[] = []
  if (old.car !== next.car) changed.push('this car')
  if (old.weather !== next.weather) changed.push('this weather')
  if (old.obstacles !== next.obstacles) changed.push('these obstacles')
  if (!old.sensors || !sameSensors(old.sensors, next.sensors)) changed.push('these sensors')
  return changed.length === 1 ? changed[0] : 'this setup'
}
