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
    // Debug: check track structure
    console.log('Track info:', {
      centerlineLength: this.track.centerline?.length || 0,
      hasInner: !!this.track.inner,
      hasOuter: !!this.track.outer,
      innerLength: this.track.inner?.length || 0,
      outerLength: this.track.outer?.length || 0,
      startX: this.track.startX,
      startY: this.track.startY
    })

    // Try different starting position strategies
    if (this.track.centerline && this.track.centerline.length > 0) {
      this.vehicle.x = this.track.centerline[0].x
      this.vehicle.y = this.track.centerline[0].y
      console.log('Using centerline[0]')
    } else if (this.track.inner && this.track.inner.length > 0 && this.track.outer && this.track.outer.length > 0) {
      // Use midpoint between inner and outer track at index 0
      this.vehicle.x = (this.track.inner[0].x + this.track.outer[0].x) / 2
      this.vehicle.y = (this.track.inner[0].y + this.track.outer[0].y) / 2
      console.log('Using midpoint of inner/outer[0]')
    } else {
      this.vehicle.x = this.track.startX
      this.vehicle.y = this.track.startY
      console.log('Using track.start (may be off-track)')
    }

    this.vehicle.vx = 0
    this.vehicle.vy = 0
    this.vehicle.heading = 0
    this.progressIdx = 0
    this.collisions = 0

    // Check if starting position is on track
    const onTrack = isOnTrack(this.track, this.vehicle.x, this.vehicle.y)
    console.log('Episode reset:', {
      startX: this.vehicle.x.toFixed(1),
      startY: this.vehicle.y.toFixed(1),
      onTrack: onTrack
    })
  }
  step(action: Float32Array) {
    const steer = action[0] * 1.0 - 0.5
    // Add a minimum throttle of 0.3 to encourage movement during learning
    // The AI can still learn to brake if needed
    const throttle = Math.max(0.3, action[1])
    const brake = Math.max(0, action[2])
    this.vehicle.applyControl({ steer, throttle, brake })
    this.world.update(0.016)
    const speed = Math.hypot(this.vehicle.vx, this.vehicle.vy)

    // Log AI control every 50 steps (roughly 0.8 seconds)
    if (Math.random() < 0.02) {
      console.log('AI control:', {
        x: this.vehicle.x.toFixed(1),
        y: this.vehicle.y.toFixed(1),
        speed: speed.toFixed(1),
        steer: steer.toFixed(2),
        throttle: throttle.toFixed(2),
        brake: brake.toFixed(2)
      })
    }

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
