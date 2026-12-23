import * as THREE from 'three'
import { clamp, lerp, wrapPi } from '../core/math'
import type { CarState } from '../core/vehicle'

const BEHIND = 6.2
const UP = 2.3
const LOOK_AHEAD = 8
const LAG = 0.25
const CLEARANCE = 1
const TOP_SPEED = 45

export type ChaseView = { position: THREE.Vector3; target: THREE.Vector3; fov: number }
export type Chase = {
  update(car: CarState, groundAt: (x: number, z: number) => number, dt: number, reduceMotion: boolean): ChaseView
  /** Forget the lag, for example after the car was put back on the road. */
  snap(): void
}

export function createChase(): Chase {
  const view: ChaseView = { position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 58 }
  let heading: number | null = null
  let height = 0
  return {
    update(car, groundAt, dt, reduceMotion) {
      const follow = 1 - Math.exp(-dt / LAG)
      if (heading === null) {
        heading = car.h
        height = car.y
      }
      heading += wrapPi(car.h - heading) * follow
      height += (car.y - height) * Math.min(1, follow * 2)
      const sin = Math.sin(heading), cos = Math.cos(heading)
      const x = car.x - sin * BEHIND, z = car.z - cos * BEHIND
      view.position.set(x, Math.max(height + UP, groundAt(x, z) + CLEARANCE), z)
      view.target.set(car.x + sin * LOOK_AHEAD, height + 0.9, car.z + cos * LOOK_AHEAD)
      view.fov = reduceMotion ? 60 : lerp(58, 68, clamp(car.u / TOP_SPEED, 0, 1))
      return view
    },
    snap() { heading = null }
  }
}
