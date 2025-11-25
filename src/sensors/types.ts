import { World } from '../sim/World'
import { Vehicle } from '../sim/Vehicle'

export interface Sensor {
  read(world: World, vehicle: Vehicle): Float32Array
  drawOverlay(ctx: CanvasRenderingContext2D, world: World, vehicle: Vehicle): void
}
