// Builds real worlds without a graphics card.

import * as THREE from 'three'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { placeObstacles } from '../../src/core/obstacles'
import { buildRoute, ROUTE_TYPES, type RouteType, type Weather } from '../../src/core/route'
import { createGround } from '../../src/core/terrain'
import type { Stage } from '../../src/view/stage'
import { buildWorld } from '../../src/view/world'

beforeAll(() => {
  const pen = new Proxy({}, { get: (_, k) => k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true })
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) })
})
afterAll(() => { vi.unstubAllGlobals() })

const build = (type: RouteType, weather: Weather = 'clear') => {
  const camera = new THREE.PerspectiveCamera(), car = new THREE.Object3D()
  const scene = new THREE.Scene(), route = buildRoute({ type, seed: 3, weather, obstacles: 'lots' })
  const obstacles = placeObstacles(route)
  const world = buildWorld({ scene, setLook() {}, camera } as unknown as Stage, route, createGround(route), obstacles, 'medium', false)
  car.position.set(route.x[10], route.y[10], route.z[10])
  world.update(car, 0.02)
  return { scene, world, route, obstacles }
}

describe.each(ROUTE_TYPES)('%s', type => {
  it.each(['rain', 'night'] as const)('frees everything it built for %s', weather => {
    const { scene, world } = build(type, weather), live = new Set<THREE.EventDispatcher<{ dispose: object }>>()
    scene.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return
      for (const part of [o.geometry, ...[o.material].flat()]) {
        live.add(part)
        part.addEventListener('dispose', () => live.delete(part))
      }
    })
    expect(live.size).toBeGreaterThan(5)
    world.dispose()
    expect(live.size).toBe(0)
    expect(scene.children).toEqual([])
  }, 30000)
})

it('a circuit draws one lap', () => {
  const { scene, world, route, obstacles } = build('circuit')
  const counts: number[] = []
  let road = 0
  scene.traverse(o => {
    if (o instanceof THREE.InstancedMesh) counts.push(o.count)
    else if (o instanceof THREE.Mesh && o.material.map && o.geometry.attributes.position.count > 100) road += o.geometry.attributes.position.count / 5 - 1
  })
  expect(road * route.ds).toBeCloseTo(route.lap!, 0)
  expect(counts).toContain(obstacles.items.length / 3)
  world.dispose()
}, 30000)

it('night has one lamp on the road without shadows, and other weather has none', () => {
  const spots = (weather: Weather) => {
    const { scene, world } = build('coast', weather), found: THREE.SpotLight[] = []
    scene.traverse(o => { if (o instanceof THREE.SpotLight) found.push(o) })
    world.dispose()
    return found.map(l => l.castShadow)
  }
  expect(spots('night')).toEqual([false])
  expect(spots('fog')).toEqual([])
}, 30000)
