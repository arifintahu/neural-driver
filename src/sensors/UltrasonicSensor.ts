import { Sensor } from './types'
import { World } from '../sim/World'
import { Vehicle } from '../sim/Vehicle'
import { isOnTrack } from '../physics/Collisions'

export class UltrasonicSensor implements Sensor {
  range: number
  beamWidth: number
  noise: number
  constructor(range = 100, beamWidth = Math.PI / 12, noise = 0) {
    this.range = range
    this.beamWidth = beamWidth
    this.noise = noise
  }
  read(world: World, vehicle: Vehicle): Float32Array {
    const half = this.beamWidth / 2
    let d = 0
    const step = 3
    const a0 = vehicle.heading
    while (d < this.range) {
      const ring = 6
      let hits = 0
      for (let i = 0; i < ring; i++) {
        const a = a0 - half + (i / (ring - 1)) * this.beamWidth
        const x = vehicle.x + Math.cos(a) * d
        const y = vehicle.y + Math.sin(a) * d
        if (!isOnTrack(world.track, x, y)) hits++
      }
      if (hits > 0) break
      d += step
    }
    const n = this.noise ? (Math.random() * 2 - 1) * this.noise : 0
    return new Float32Array([Math.min(this.range, d) / this.range + n])
  }
  drawOverlay(ctx: CanvasRenderingContext2D, _world: World, vehicle: Vehicle) {
    ctx.strokeStyle = 'rgba(255,200,0,0.35)'
    ctx.beginPath()
    ctx.moveTo(vehicle.x, vehicle.y)
    ctx.arc(vehicle.x, vehicle.y, this.range, vehicle.heading - this.beamWidth / 2, vehicle.heading + this.beamWidth / 2)
    ctx.stroke()
  }
}
