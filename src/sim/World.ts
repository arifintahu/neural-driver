import { Track } from './Track'
import { Vehicle } from './Vehicle'

export class World {
  track: Track
  vehicles: Vehicle[]
  obstacles: Array<{ x: number; y: number; r: number }>
  obstacleDensity: number
  manualActive: boolean

  constructor(track: Track, vehicles: Vehicle[]) {
    this.track = track
    this.vehicles = vehicles
    this.obstacles = []
    this.obstacleDensity = 0.125
    this.manualActive = false
  }

  addVehicle(v: Vehicle) {
    this.vehicles.push(v)
  }

  update(dt: number) {
    for (const v of this.vehicles) v.update(dt, this)
    for (let i = 0; i < this.vehicles.length; i++) {
      for (let j = i + 1; j < this.vehicles.length; j++) {
        const a = this.vehicles[i]
        const b = this.vehicles[j]
        const dx = b.x - a.x
        const dy = b.y - a.y
        const d = Math.hypot(dx, dy)
        if (d > 0 && d < 20) {
          const push = (20 - d) * 0.02
          const nx = dx / d
          const ny = dy / d
          a.vx -= nx * push
          a.vy -= ny * push
          b.vx += nx * push
          b.vy += ny * push
        }
      }
    }
  }
}
