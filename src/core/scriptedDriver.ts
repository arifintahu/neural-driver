// A simple driver that follows the middle of the left lane. It proves that a road can be driven.

import { safeSpeed } from './controls'
import type { Drive } from './drive'
import { clamp } from './math'
import { pointAt } from './route'
import { roadGrip } from './surface'
import { G, type Input } from './vehicle'

export function driveByScript(d: Drive): Input {
  const { car, spec, route } = d
  const target = pointAt(route, d.place.s + 3 + 0.25 * car.u, -route.half / 2)
  const dx = target.x - car.x, dz = target.z - car.z
  const angle = Math.atan2(dx, dz) - car.h
  const wheel = Math.atan(-2 * (spec.toFront + spec.toRear) * Math.sin(angle) / Math.max(1, Math.hypot(dx, dz)))
  const grip = roadGrip(route, spec) * G
  const speed = Math.min(40, safeSpeed(route, d.place.s, 0.47 * grip, Math.min(5, 0.55 * grip)))
  return {
    steer: clamp(wheel / spec.maxSteer, -1, 1),
    throttle: clamp((speed - car.u) * 0.5, 0, 1),
    brake: clamp((car.u - speed) * 0.3, 0, 1),
    handbrake: 0
  }
}
