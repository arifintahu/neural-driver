import { Track } from '../src/sim/Track.js'
import { Vehicle } from '../src/sim/Vehicle.js'
import { World } from '../src/sim/World.js'
import { isOnTrack } from '../src/physics/Collisions.js'

export function runSmoke() {
  const t = new Track(800, 600)
  const v = new Vehicle(t.startX, t.startY, 0)
  const w = new World(t, [v])
  const on = isOnTrack(t, v.x, v.y)
  if (!on) throw new Error('vehicle should start on track')
  v.applyControl({ steer: 0.2, throttle: 1, brake: 0 })
  w.update(0.016)
  return true
}
