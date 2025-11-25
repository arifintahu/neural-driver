import { World } from '../sim/World'

export class TimeTrialScenario {
  apply(world: World) {
    while (world.vehicles.length > 1) world.vehicles.pop()
    world.obstacles = []
  }
}
