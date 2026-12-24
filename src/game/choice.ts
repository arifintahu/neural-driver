// What the player picked: a car, a road, and what the AI can see.

import { isCarId, type CarId } from '../core/cars'
import type { Setup } from '../core/practice'
import { hasTraffic, isRouteSpec, type RouteSpec } from '../core/route'
import { DEFAULT_SENSORS, isSensors, type Sensors } from '../core/sensors'

export type Choice = { car: CarId; route: RouteSpec; sensors: Sensors }

export const FIRST_CHOICE: Choice = {
  car: 'crossover', route: { type: 'coast', seed: 3, weather: 'clear', obstacles: 'some' }, sensors: DEFAULT_SENSORS
}

/** Null when it cannot be read. Choices from before there were sensors get the usual ones. */
export function readChoice(x: unknown): Choice | null {
  const c = x as Choice | null | undefined
  if (!isCarId(c?.car) || !isRouteSpec(c!.route)) return null
  return { car: c!.car, route: c!.route, sensors: isSensors(c!.sensors) ? c!.sensors : DEFAULT_SENSORS }
}

/** Changes the road. A kind of road without slow cars gets some obstacles instead. */
export function withRoute(c: Choice, part: Partial<RouteSpec>): Choice {
  const route = { ...c.route, ...part }
  if (route.obstacles === 'traffic' && !hasTraffic(route.type)) route.obstacles = 'some'
  return { ...c, route }
}

/** Best times are kept under this name. Everything in it changes how fast the road can be driven. */
export const bestKey = ({ car, route: { type, seed, weather, obstacles } }: Omit<Choice, 'sensors'>) =>
  [type, seed, weather, obstacles, car].join('/')

export const setupOf = ({ car, route: { type, weather, obstacles }, sensors }: Choice): Setup =>
  ({ type, weather, obstacles, car, sensors })
