// What is under the car, and how much it grips.

import type { CarSpec } from './cars'
import type { Route, RouteType, Weather } from './route'

export type Surface = 'tarmac' | 'kerb' | 'gravel' | 'grass' | 'dirt' | 'snow' | 'ice'

const ROAD: Record<RouteType, Surface> = { coast: 'tarmac', circuit: 'tarmac', forest: 'dirt', snow: 'snow' }
const BESIDE: Record<RouteType, Surface> = { coast: 'grass', circuit: 'gravel', forest: 'grass', snow: 'snow' }
/** Only a circuit has kerbs, just outside the road. */
export const KERB = 1

const RAIN = 0.75
/** `share` of the car's own grip on tarmac or on loose ground. */
const GRIP: Record<Surface, { loose: boolean; share: number; rain: number }> = {
  tarmac: { loose: false, share: 1, rain: RAIN },
  kerb: { loose: false, share: 0.9, rain: RAIN },
  gravel: { loose: true, share: 0.8, rain: 1 },
  grass: { loose: true, share: 1, rain: 1 },
  dirt: { loose: true, share: 1, rain: RAIN },
  snow: { loose: true, share: 0.6, rain: 1 },
  ice: { loose: true, share: 0.36, rain: 1 }
}

export function surfaceAt(r: Route, s: number, offset: number): Surface {
  const { type } = r.spec, away = Math.abs(offset)
  if (away <= r.half) return r.ice.some(([from, to]) => s >= from && s <= to) ? 'ice' : ROAD[type]
  return type === 'circuit' && away <= r.half + KERB ? 'kerb' : BESIDE[type]
}

export function gripOn(surface: Surface, spec: CarSpec, weather: Weather): { mu: number; loose: boolean } {
  const { loose, share, rain } = GRIP[surface]
  return { mu: (loose ? spec.muLoose : spec.muTarmac) * share * (weather === 'rain' ? rain : 1), loose }
}

/** Grip of the road itself, leaving out ice. Drivers plan their speed with it. */
export const roadGrip = (r: Route, spec: CarSpec) => gripOn(ROAD[r.spec.type], spec, r.spec.weather).mu
