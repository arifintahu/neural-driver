import { Track } from './Track'
import { isOnTrack } from '../physics/Collisions'
import { World } from './World'

export class Vehicle {
  x: number
  y: number
  heading: number
  vx = 0
  vy = 0
  steer = 0
  throttle = 0
  brake = 0
  lap = 0
  progressIdx = 0
  _colliding = false
  collisions = 0

  constructor(x: number, y: number, heading: number) {
    this.x = x
    this.y = y
    this.heading = heading
  }

  applyControl(c: { steer: number; throttle: number; brake: number }) {
    this.steer = c.steer
    this.throttle = c.throttle
    this.brake = c.brake
  }

  update(dt: number, world: World) {
    const maxSteer = 0.8
    const accel = 600 * Math.max(0, this.throttle)
    const brake = 600 * Math.max(0, this.brake)
    const speed = Math.hypot(this.vx, this.vy)
    const dirX = Math.cos(this.heading)
    const dirY = Math.sin(this.heading)
    if (world.manualActive) {
      const fwd = 600 * Math.max(0, this.throttle)
      const back = 600 * Math.max(0, this.brake)
      const mag = fwd - back
      this.vx = dirX * mag
      this.vy = dirY * mag
    } else {
      this.vx += dirX * (accel - brake) * dt
      this.vy += dirY * (accel - brake) * dt
      const drag = 0.99
      this.vx *= drag
      this.vy *= drag
    }
    this.heading += Math.max(-maxSteer, Math.min(maxSteer, this.steer)) * dt * (0.4 + speed * 0.003)
    const nx = this.x + this.vx * dt
    const ny = this.y + this.vy * dt

    // Debug logging
    if (Math.random() < 0.01) {
      console.log('Vehicle update:', {
        dt,
        vx: this.vx.toFixed(2),
        vy: this.vy.toFixed(2),
        oldX: this.x.toFixed(1),
        oldY: this.y.toFixed(1),
        newX: nx.toFixed(1),
        newY: ny.toFixed(1),
        manualActive: world.manualActive
      })
    }

    if (world.manualActive) {
      this.x = nx
      this.y = ny
    } else {
      // Always allow movement during AI training
      // The Environment class will detect off-track and end the episode
      this.x = nx
      this.y = ny
      if (!isOnTrack(world.track, nx, ny)) {
        this.collisions++
      }
    }
    let colliding = false
    for (const o of world.obstacles) {
      const dx = o.x - this.x
      const dy = o.y - this.y
      const d = Math.hypot(dx, dy)
      if (d < o.r + 8) {
        const nx2 = dx / (d || 1)
        const ny2 = dy / (d || 1)
        if (!world.manualActive) {
          this.vx -= nx2 * 1.2
          this.vy -= ny2 * 1.2
        }
        colliding = true
      }
    }
    if (colliding && !this._colliding) this.collisions++
    this._colliding = colliding

    if (world.track.centerline.length > 0) {
      const i = this.progressIdx
      const nxt = (i + 1) % world.track.centerline.length
      const p = world.track.centerline[i]
      const q = world.track.centerline[nxt]
      const vx = q.x - p.x
      const vy = q.y - p.y
      const wpx = this.x - p.x
      const wpy = this.y - p.y
      const denom = vx * vx + vy * vy + 1e-6
      const t = (vx * wpx + vy * wpy) / denom
      if (t >= 1) {
        this.progressIdx = nxt
        if (nxt === 0) this.lap++
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.save()
    ctx.translate(this.x, this.y)
    ctx.rotate(this.heading)
    ctx.fillStyle = '#2dd4bf'
    ctx.fillRect(-12, -6, 24, 12)
    ctx.restore()
  }
}
