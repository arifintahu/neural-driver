// What the car sounds like right now. The sound itself is made in `sound.ts`.

import { CARS } from '../core/cars'
import type { Drive } from '../core/drive'
import { clamp } from '../core/math'
import { gripOn, surfaceAt } from '../core/surface'

export type CarSound = { engineHz: number; engineVolume: number; tyreVolume: number; loose: boolean }

/** The highest speed in each gear, in m/s. */
const GEARS = [9, 17, 27, 40, 75]
const IDLE = 1000, HIGHEST = 6000
const MASSES = CARS.map(car => car.mass), LIGHTEST = Math.min(...MASSES), HEAVIEST = Math.max(...MASSES)
const RUMBLE = 0.2

export function soundOf({ car, spec, route, place, applied }: Drive): CarSound {
  const speed = Math.abs(car.u), top = GEARS.find(g => speed <= g) ?? GEARS[GEARS.length - 1]
  const rounds = IDLE + (HIGHEST - IDLE) * Math.min(1, speed / top)
  const deeper = 0.25 * (spec.mass - LIGHTEST) / (HEAVIEST - LIGHTEST)
  const { loose } = gripOn(surfaceAt(route, place.s, place.offset), spec, route.spec.weather)
  const slide = clamp((Math.abs(car.v) - 1.5) / 4.5, 0, 1)
  return {
    engineHz: rounds / 30 * (1 - deeper), engineVolume: 0.25 + 0.35 * applied.throttle,
    tyreVolume: Math.max(slide, loose ? RUMBLE * Math.min(1, speed / 25) : 0), loose
  }
}

/** `speed` is in m/s, before the crash. */
export const crashVolume = (speed: number) => clamp(speed / 25, 0, 1)
