import { World } from '../sim/World'

export class ObstaclesScenario {
  apply(world: World) {
    world.obstacles = []
    const step = Math.max(1, Math.floor(1 / (world.obstacleDensity || 0.125)))
    for (let i = 0; i < world.track.centerline.length; i += step) {
      const p = world.track.centerline[i]
      world.obstacles.push({ x: p.x + (Math.random() * 40 - 20), y: p.y + (Math.random() * 40 - 20), r: 10 + Math.random() * 10 })
    }
  }
}
