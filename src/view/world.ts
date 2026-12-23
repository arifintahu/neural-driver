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

export type World = { update(p: THREE.Vector3): void; setQuality(q: Quality): void; dispose(): void }

export function buildWorld(stage: Stage, route: Route, ground: Ground, obstacles: ObstacleSet, quality: Quality): World {
  const look = lookOf(route.spec.type, route.spec.weather)
  stage.setLook(look)
  const tiles = createGroundView(stage.scene, route, ground, look)
  const scenery = createScenery(stage.scene, route, ground, look)
  const props = createProps(stage.scene, route, ground, obstacles, look)
  let viewDistance = 0

  const world: World = {
    update(p) {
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
    }
  }
  world.setQuality(quality)
  return world
}
