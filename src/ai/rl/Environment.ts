import { World } from '../../sim/World'
import { Vehicle } from '../../sim/Vehicle'
import { Track } from '../../sim/Track'
import { isOnTrack } from '../../physics/Collisions'

export class Environment {
  world: World
  vehicle: Vehicle
  track: Track
  progressIdx = 0
  collisions = 0
  constructor(world: World) {
    this.world = world
    this.vehicle = world.vehicles[0]
    this.track = world.track
  }
  reset() {
    this.vehicle.x = this.track.startX
    this.vehicle.y = this.track.startY
    this.vehicle.vx = 0
    this.vehicle.vy = 0
    this.vehicle.heading = 0
    this.progressIdx = 0
    this.collisions = 0
  }
  step(action: Float32Array) {
    const steer = action[0] * 1.0 - 0.5
    const throttle = Math.max(0, action[1])
    const brake = Math.max(0, action[2])
    this.vehicle.applyControl({ steer, throttle, brake })
    this.world.update(0.016)
    const speed = Math.hypot(this.vehicle.vx, this.vehicle.vy)
    const on = isOnTrack(this.track, this.vehicle.x, this.vehicle.y)
    const steerPenalty = Math.abs(steer) * 0.01
    let progress = 0
    if (this.track.centerline.length) {
      const i = this.progressIdx
      const nxt = (i + 1) % this.track.centerline.length
      const p = this.track.centerline[i]
      const q = this.track.centerline[nxt]
      const vx = q.x - p.x
      const vy = q.y - p.y
      const wx = this.vehicle.x - p.x
      const wy = this.vehicle.y - p.y
      const dot = (vx * wx + vy * wy) / (Math.hypot(vx, vy) + 1e-6)
      if (dot > 0) { progress = dot * 0.001; this.progressIdx = nxt }
    }
    for (const o of this.world.obstacles) {
      const d = Math.hypot(o.x - this.vehicle.x, o.y - this.vehicle.y)
      if (d < o.r + 8) { this.collisions++ }
    }
    const reward = on ? speed * 0.01 + progress - steerPenalty : -1
    const done = !on
    return { reward, done }
  }
}
