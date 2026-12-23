// What the player picked: a car and a road.

import { isCarId, type CarId } from '../core/cars'
import type { Setup } from '../core/practice'
import { isRouteSpec, type RouteSpec } from '../core/route'
import { DEFAULT_SENSORS } from '../core/sensors'

export type Choice = { car: CarId; route: RouteSpec }

export const FIRST_CHOICE: Choice = { car: 'crossover', route: { type: 'coast', seed: 3, weather: 'clear', obstacles: 'some' } }

export const isChoice = (x: unknown): x is Choice => {
  const c = x as Choice | null | undefined
  return isCarId(c?.car) && isRouteSpec(c!.route)
}

/** Best times are kept under this name. Everything in it changes how fast the road can be driven. */
export const bestKey = ({ car, route: { type, seed, weather, obstacles } }: Choice) =>
  [type, seed, weather, obstacles, car].join('/')

export const setupOf = ({ car, route: { type, weather, obstacles } }: Choice): Setup =>
  ({ type, weather, obstacles, car, sensors: DEFAULT_SENSORS })
