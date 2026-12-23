// The names of cars, roads and weather, as the player reads them.

import { carById, type CarId } from '../core/cars'
import type { RouteSpec, RouteType } from '../core/route'

export const ROUTE_NAMES: Record<RouteType, string> = {
  coast: 'Coast road', circuit: 'Grand Prix circuit', forest: 'Forest trail', snow: 'Snow pass'
}

const WEATHER_NAMES: Record<RouteSpec['weather'], string> = { clear: 'Clear', rain: 'Rain', fog: 'Fog', night: 'Night' }

export const weatherName = (type: RouteType, weather: RouteSpec['weather']) =>
  type === 'snow' && weather === 'rain' ? 'Snowfall' : WEATHER_NAMES[weather]

/** The road inside a sentence. */
export const roadInText = (type: RouteType) => type === 'circuit' ? ROUTE_NAMES[type] : ROUTE_NAMES[type].toLowerCase()

/** The car inside a sentence. Only the abbreviations keep their capitals. */
export function carInText(id: CarId): string {
  const { name } = carById(id)
  return name === name.toUpperCase() ? name : name.toLowerCase()
}
