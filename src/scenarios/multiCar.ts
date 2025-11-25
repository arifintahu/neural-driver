import { World } from '../sim/World'
import { Vehicle } from '../sim/Vehicle'

export class MultiCarScenario {
  apply(world: World) {
    while (world.vehicles.length < 2) {
      const h = Math.atan2(
        world.track.centerline[1].y - world.track.centerline[0].y,
        world.track.centerline[1].x - world.track.centerline[0].x
      )
      world.addVehicle(new Vehicle(world.track.startX + 20, world.track.startY + 20, h))
    }
  }
}
