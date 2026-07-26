import { World } from './World'
import { Vehicle } from './Vehicle'
import { Track } from './Track'
import { LidarSensor } from '../sensors/LidarSensor'
import { UltrasonicSensor } from '../sensors/UltrasonicSensor'
import { CameraSensor } from '../sensors/CameraSensor'
import { isOnTrack } from '../physics/Collisions'

export class Simulation {
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private world: World
  private running = false
  private last = 0
  private sensors: Array<{ s: any }>
  private simTimer: any = null
  private onMetrics?: (m: { speed: number; lap: number; collisions: number; reward: number }) => void
  private overlay = { lidar: true, ultrasonic: true, camera: true }
  private manualEnabled = false
  private autoDriveEnabled = true
  private autoLogLast = 0
  private targetSpeed = 200

  setTargetSpeed(s: number) { this.targetSpeed = s }
  setSensors(s: any[]) { this.sensors = s.map(x => ({ s: x })) }

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D not available')
    this.ctx = ctx
    const track = new Track(this.canvas.width, this.canvas.height)
    const h = Math.atan2(track.centerline[1].y - track.centerline[0].y, track.centerline[1].x - track.centerline[0].x)
    const vehicle = new Vehicle(track.startX, track.startY, h)
    this.world = new World(track, [vehicle])
      ; (this.world as any).ctx = this.ctx
    this.world.manualActive = false
    this.sensors = [{ s: new LidarSensor(24) }, { s: new UltrasonicSensor() }, { s: new CameraSensor() }]
  }

  start() {
    if (this.running) return
    this.running = true
    this.last = performance.now()
    this.autoDriveEnabled = true
    if (!this.simTimer) this.simTimer = setInterval(() => { this.preUpdate(); this.world.update(0.016) }, 16)
    requestAnimationFrame(this.loop)
  }

  pause() {
    this.running = false
    if (this.simTimer) { clearInterval(this.simTimer); this.simTimer = null }
  }

  reset() {
    const t = new Track(this.canvas.width, this.canvas.height)
    const i = Math.floor(Math.random() * t.centerline.length)
    const p = t.centerline[i]
    const q = t.centerline[(i + 1) % t.centerline.length]
    const h = Math.atan2(q.y - p.y, q.x - p.x)
    const v = new Vehicle(p.x, p.y, h)
    v.progressIdx = i
    this.world = new World(t, [v])
      ; (this.world as any).ctx = this.ctx
    this.world.manualActive = false
  }

  setScenario(_scenario: { apply: (w: World) => void }) {
    _scenario.apply(this.world)
  }

  private loop = (ts: number) => {
    if (!this.running) return
    this.last = ts
    this.render()
    requestAnimationFrame(this.loop)
  }

  private render() {
    const ctx = this.ctx
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    this.world.track.draw(ctx)
    ctx.fillStyle = '#ef4444'
    for (const o of this.world.obstacles) {
      ctx.beginPath()
      ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2)
      ctx.fill()
    }
    for (const v of this.world.vehicles) v.draw(ctx)
    const v = this.world.vehicles[0]
    for (const { s } of this.sensors) {
      if (s instanceof LidarSensor && !this.overlay.lidar) continue
      if (s instanceof UltrasonicSensor && !this.overlay.ultrasonic) continue
      if (s instanceof CameraSensor && !this.overlay.camera) continue
      s.drawOverlay(ctx, this.world, v)
    }
    if (this.onMetrics) this.onMetrics({ speed: Math.hypot(v.vx, v.vy), lap: v.lap, collisions: v.collisions, reward: 0 })
  }
  setOnMetricsUpdate(cb: (m: { speed: number; lap: number; collisions: number; reward: number }) => void) { this.onMetrics = cb }
  regenerateTrack(opts: { trackWidth?: number; points?: number; rxScale?: number; ryScale?: number }) {
    const t = new Track(this.canvas.width, this.canvas.height, opts)
    this.world.track = t
    for (const v of this.world.vehicles) {
      v.x = t.startX
      v.y = t.startY
      v.vx = 0
      v.vy = 0
      const h = Math.atan2(t.centerline[1].y - t.centerline[0].y, t.centerline[1].x - t.centerline[0].x)
      v.heading = h
      v.lap = 0
      v.progressIdx = 0
      v.collisions = 0
    }
  }
  getWorld() { return this.world }
  getSensors() { return this.sensors.map(x => x.s) }
  getStateVector(): Float32Array {
    const v = this.world.vehicles[0]
    const parts: number[] = []
    for (const { s } of this.sensors) {
      const r = s.read(this.world, v) as Float32Array
      for (let i = 0; i < r.length; i++) parts.push(r[i])
    }
    return new Float32Array(parts)
  }
  setOverlayVisibility(overlay: Partial<{ lidar: boolean; ultrasonic: boolean; camera: boolean }>) {
    this.overlay = { ...this.overlay, ...overlay }
  }
  applyManualControl(ctrl: { steer: number; throttle: number; brake: number }) {
    const v = this.world.vehicles[0]
    v.applyControl(ctrl)
  }
  setManualEnabled(on: boolean) { this.manualEnabled = on; this.world.manualActive = on }
  setAutoDriveEnabled(on: boolean) { this.autoDriveEnabled = on }
  private preUpdate() {
    const v = this.world.vehicles[0]
    const t = this.world.track
    if (this.manualEnabled) return
    if (!this.autoDriveEnabled) return
    const speed = Math.hypot(v.vx, v.vy)
    let nearest = v.progressIdx
    let best = Infinity
    const len = t.centerline.length
    for (let k = -10; k <= 10; k++) {
      const i = (v.progressIdx + len + k) % len
      const p = t.centerline[i]
      const d = Math.hypot(p.x - v.x, p.y - v.y)
      if (d < best) { best = d; nearest = i }
    }
    const look = Math.min(24, Math.max(6, Math.floor(8 + speed * 0.04)))
    const idx = (nearest + look) % len
    const target = t.centerline[idx]
    const dx = target.x - v.x
    const dy = target.y - v.y
    const desired = Math.atan2(dy, dx)
    let diff = desired - v.heading
    while (diff > Math.PI) diff -= Math.PI * 2
    while (diff < -Math.PI) diff += Math.PI * 2
    const steer = Math.max(-0.35, Math.min(0.35, diff * 0.5))
    const prev = t.centerline[(idx + len - 1) % len]
    const next = t.centerline[(idx + 1) % len]
    const a1 = Math.atan2(target.y - prev.y, target.x - prev.x)
    const a2 = Math.atan2(next.y - target.y, next.x - target.x)
    let curve = a2 - a1; while (curve > Math.PI) curve -= Math.PI * 2; while (curve < -Math.PI) curve += Math.PI * 2
    const curveMag = Math.abs(curve)
    const base = this.targetSpeed
    // Allow slowing down more for corners, but respect the base speed
    const cornerSpeed = Math.max(base * 0.3, base - curveMag * 150)
    const targetSpeedVal = cornerSpeed

    const error = targetSpeedVal - speed
    let throttle = 0
    let brake = 0

    if (error > 0) {
      throttle = Math.min(1, error * 0.1)
    } else {
      // Brake if significantly over speed
      brake = Math.min(1, -error * 0.1)
    }

    const now = Date.now()
    // Calculate reward for UI display (simplified version of Environment.ts)
    const onTrack = isOnTrack(t, v.x, v.y)
    const reward = onTrack ? speed * 0.01 : -1

    if (now - this.autoLogLast > 200) {
      // eslint-disable-next-line no-console
      // console.log('auto', { x: Number(v.x.toFixed(2)), y: Number(v.y.toFixed(2)), speed: Number(speed.toFixed(2)), target: Number(targetSpeedVal.toFixed(2)), throttle: Number(throttle.toFixed(2)), brake: Number(brake.toFixed(2)) })
      this.autoLogLast = now
    }
    v.applyControl({ steer, throttle, brake })

    if (this.onMetrics) this.onMetrics({ speed, lap: v.lap, collisions: v.collisions, reward })
  }
}
