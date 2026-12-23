import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { placeObstacles } from '../core/obstacles'
import { buildRoute, pointAt } from '../core/route'
import { createGround } from '../core/terrain'
import { createStage } from '../view/stage'
import { buildWorld } from '../view/world'

/** Temporary: shows the world from a point on the road, until the game loop exists. */
export function App() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const route = buildRoute({ type: 'coast', seed: 3, weather: 'clear', obstacles: 'some' })
    const ground = createGround(route), obstacles = placeObstacles(route)
    const stage = createStage(canvas.current!, 'high')
    const t0 = performance.now()
    const world = buildWorld(stage, route, ground, obstacles, 'high')
    const show = (s: number, offset = 2, up = 2.4) => {
      const p = pointAt(route, s, offset), q = pointAt(route, s + 14, offset)
      stage.camera.position.set(p.x, p.y + up, p.z)
      stage.camera.lookAt(q.x, q.y + 1, q.z)
      const at = new THREE.Vector3(q.x, q.y, q.z)
      stage.resize(window.innerWidth, window.innerHeight)
      const t = performance.now()
      world.update(at)
      const cpu = performance.now() - t
      stage.follow(at)
      stage.render()
      return { cpu, calls: stage.renderer.info.render.calls, triangles: stage.renderer.info.render.triangles }
    }
    Object.assign(window, { show, stage, world, route, obstacles, built: performance.now() - t0, THREE })
    show(14)
    return () => { world.dispose(); stage.dispose() }
  }, [])
  return <canvas ref={canvas} style={{ position: 'fixed', inset: 0, width: '100%', height: '100%' }} />
}
