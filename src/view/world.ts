// Everything that belongs to one road: ground, scenery and props.

import type * as THREE from 'three'
import type { ObstacleSet } from '../core/obstacles'
import type { Route } from '../core/route'
import type { Ground } from '../core/terrain'
import { createGroundView } from './ground'
import { fogOf, lookOf } from './look'
import { createProps } from './props'
import { QUALITY, type Quality } from './quality'
import { createScenery } from './scenery'
import type { Stage } from './stage'
import { createWeather } from './weather'

export type World = {
  /** Call it once the camera is in place. */
  update(car: THREE.Object3D, dt: number): void
  setQuality(q: Quality): void
  dispose(): void
}

export function buildWorld(
  stage: Stage, route: Route, ground: Ground, obstacles: ObstacleSet, quality: Quality, reducedMotion: boolean
): World {
  const look = lookOf(route.spec.type, route.spec.weather)
  stage.setLook(look)
  const tiles = createGroundView(stage.scene, route, ground, look)
  const scenery = createScenery(stage.scene, route, ground, look)
  const props = createProps(stage.scene, route, ground, obstacles, look)
  const weather = createWeather(stage.scene, look, reducedMotion)
  let viewDistance = 0

  const world: World = {
    update(car, dt) {
      const p = car.position
      weather.update(car, stage.camera.position, dt)
      tiles.update(p, viewDistance)
      scenery.update(p, viewDistance)
      props.update(p, viewDistance)
    },
    setQuality(q) {
      // Nothing behind the fog needs to be there.
      viewDistance = fogOf(look, QUALITY[q].viewDistance).far
      scenery.setDensity(QUALITY[q].trees, QUALITY[q].grass)
    },
    dispose() {
      tiles.dispose()
      scenery.dispose()
      props.dispose()
      weather.dispose()
    }
  }
  world.setQuality(quality)
  return world
}
