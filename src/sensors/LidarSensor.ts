import { Sensor } from './types'
import { World } from '../sim/World'
import { Vehicle } from '../sim/Vehicle'
import { isOnTrack } from '../physics/Collisions'

export class LidarSensor implements Sensor {
  beams: number
  fov: number
  range: number
  noise: number
  constructor(beams = 16, fov = Math.PI * 1.5, range = 300, noise = 0) {
    this.beams = beams
    this.fov = fov
    this.range = range
    this.noise = noise
  }
  read(world: World, vehicle: Vehicle): Float32Array {
    const out = new Float32Array(this.beams)
    const half = this.fov / 2
    for (let i = 0; i < this.beams; i++) {
      const a = vehicle.heading - half + (i / (this.beams - 1)) * this.fov
      let d = 0
      const step = 4
      while (d < this.range) {
        const x = vehicle.x + Math.cos(a) * d
        const y = vehicle.y + Math.sin(a) * d
        if (!isOnTrack(world.track, x, y)) break
        d += step
      }
      const n = this.noise ? (Math.random() * 2 - 1) * this.noise : 0
      out[i] = Math.min(this.range, d) / this.range + n
    }
    return out
  }
  drawOverlay(ctx: CanvasRenderingContext2D, _world: World, vehicle: Vehicle) {
    const half = this.fov / 2
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'
    ctx.lineWidth = 1
    for (let i = 0; i < this.beams; i++) {
      const a = vehicle.heading - half + (i / (this.beams - 1)) * this.fov
      ctx.beginPath()
      ctx.moveTo(vehicle.x, vehicle.y)
      ctx.lineTo(vehicle.x + Math.cos(a) * this.range, vehicle.y + Math.sin(a) * this.range)
      ctx.stroke()
    }
  }
}
