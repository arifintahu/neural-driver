// The slow cars on the road. There are only a few models, which are used again for the cars that come next.

import * as THREE from 'three'
import { carById, type CarId } from '../core/cars'
import { DT, type Drive } from '../core/drive'
import { smoothstep } from '../core/math'
import type { RouteSpec } from '../core/route'
import { createCar, followGround } from '../core/vehicle'
import { createCarModel } from './carModel'
import type { Spot } from './shapes'

export type SlowCars = {
  /** `me` is the car that the camera follows. */
  show(at: Spot[], me: { x: number; z: number }, dt: number): void
  dispose(): void
}

/** Never yellow or blue, which are the player and the AI. */
const LOOKS: [CarId, string][] = [['mpv', '#e8e8e4'], ['suv', '#9aa3a8'], ['mpv', '#2f5d46'], ['suv', '#8c2f2b']]
/** A slow car moves less than this between two pictures, also in fast practice. */
const SAME_CAR = 20
const FAR_BEHIND = 30

/** Where to draw the slow cars of a drive. `alpha` is how far the picture is between the last two steps. */
export function slowSpots(d: Drive, alpha: number): Spot[] {
  const back = d.status === 'driving' ? (1 - alpha) * DT : 0
  return d.traffic.filter(car => car.s > d.place.s - FAR_BEHIND).map(({ x, y, z, heading, speed }) =>
    ({ x: x - Math.sin(heading) * speed * back, y, z: z - Math.cos(heading) * speed * back, heading }))
}

export function createSlowCars(
  scene: THREE.Scene, weather: RouteSpec['weather'], height: (x: number, z: number) => number
): SlowCars {
  const models = LOOKS.map(([id, colour]) => {
    const spec = carById(id), model = createCarModel(spec, colour)
    model.setLamps(weather === 'night')
    model.object.visible = false
    scene.add(model.object)
    return { spec, model, at: null as Spot | null }
  })
  const away = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

  return {
    show(at, me, dt) {
      const spots = [...at].sort((a, b) => away(a, me) - away(b, me)).slice(0, models.length)
      const free = new Set(models), next = new Map<Spot, typeof models[number]>()
      const pairs = spots.flatMap(spot => models.flatMap(m => m.at ? [{ spot, m, moved: away(m.at, spot) }] : []))
      for (const { spot, m, moved } of pairs.sort((a, b) => a.moved - b.moved)) {
        if (moved < SAME_CAR && free.has(m) && !next.has(spot)) {
          next.set(spot, m)
          free.delete(m)
        }
      }
      const known = new Set(next.keys())
      for (const spot of spots) {
        if (next.has(spot)) continue
        const [m] = free
        next.set(spot, m)
        free.delete(m)
      }
      for (const m of free) {
        m.at = null
        m.model.object.visible = false
      }
      for (const [spot, m] of next) {
        const car = createCar(spot), speed = known.has(spot) && dt > 0 ? away(m.at!, spot) / dt : 0
        followGround(car, m.spec, height)
        m.model.update(car, speed, dt)
        if (weather !== 'clear') {
          const { far } = scene.fog as THREE.Fog
          m.model.setTailsInFog(1 - smoothstep(far, far * 1.6, away(spot, me)))
        }
        m.model.object.visible = true
        m.at = spot
      }
    },
    dispose() {
      for (const { model } of models) {
        scene.remove(model.object)
        model.dispose()
      }
    }
  }
}
