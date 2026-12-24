// Trees, bushes, rocks and roadside grass, all drawn as instances.

import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fbm, lerp, noise2, rng, smoothstep } from '../core/math'
import { pointAt, type Route } from '../core/route'
import { SEA_LEVEL, type Ground } from '../core/terrain'
import type { Look, PlantKind } from './look'
import { disposeTree } from './stage'

export type SceneryItem = { kind: PlantKind; x: number; y: number; z: number; scale: number; turn: number }

type Shape = {
  geometry: () => THREE.BufferGeometry
  tints: number[]
  /** Smallest size and how much is added at most. */
  size: [number, number]
  shadow: boolean
}
const SHAPES: Record<PlantKind, Shape> = {
  pine: { geometry: () => pine(), tints: [0x3f5e2e, 0x4b6a33, 0x36542c], size: [0.75, 1], shadow: true },
  bush: { geometry: () => bush(), tints: [0x5b7434, 0x76843f], size: [0.35, 0.8], shadow: true },
  rock: { geometry: () => rock(), tints: [0x9a8c78, 0x877b6a], size: [0.35, 0.8], shadow: false },
  fern: { geometry: () => fern(), tints: [0x5f7d33, 0x748a3c, 0x4f6d2e], size: [0.6, 0.8], shadow: false },
  mossRock: { geometry: () => rock(), tints: [0x66704a, 0x7a7862, 0x5a6a3c], size: [0.4, 1.1], shadow: false },
  tree: { geometry: () => tree(), tints: [0x557a35, 0x6a8a3e, 0x4a6e33], size: [0.8, 0.7], shadow: true },
  snowPine: { geometry: () => pine(true), tints: [0xffffff, 0xeef3f8], size: [0.75, 1], shadow: true },
  snowRock: { geometry: () => rock(true), tints: [0xffffff, 0xe6ebf0], size: [0.4, 1.2], shadow: false }
}
/** Bushes keep clear of the guard rail, 11.4 m to the right. */
const RAIL_GAP = [9.4, 13.4]
const CHUNK = 200

/** Solid things must stay further from the road than the car can get, which is `half` + 6 m. */
export function sceneryPlan(route: Route, ground: Ground, { plants, sea }: Look): SceneryItem[] {
  const r = rng(route.spec.seed * 53 + 5), plan: SceneryItem[] = []
  for (const { kind, count, keepOff, spread, left: share, clumps } of plants) {
    const [smallest, more] = SHAPES[kind].size
    for (let k = 0; k < count; k++) {
      const left = share === 1 || r() < share
      const away = keepOff + r() ** 1.5 * spread[left ? 0 : 1]
      const p = pointAt(route, r() * (route.lap ?? route.length), left ? -away : away)
      const scale = smallest + r() * more, turn = r() * Math.PI * 2
      // On the inside of a bend the point may be closer to another part of the road.
      const offset = ground.near(p.x, p.z)?.offset ?? 0
      if (Math.abs(offset) < keepOff || (sea && offset > RAIL_GAP[0] && offset < RAIL_GAP[1])) continue
      if (clumps && fbm(p.x * 0.025 + 9, p.z * 0.025, 4) < 0.44) continue
      const y = ground.height(p.x, p.z)
      if (sea && y < SEA_LEVEL + 3) continue
      plan.push({ kind, x: p.x, y, z: p.z, scale, turn })
    }
  }
  return plan
}

export type SceneryView = {
  update(p: THREE.Vector3, viewDistance: number): void
  setDensity(trees: number, grass: number): void
  dispose(): void
}

export function createScenery(scene: THREE.Scene, route: Route, ground: Ground, look: Look): SceneryView {
  const group = new THREE.Group()
  scene.add(group)
  const geometry = new Map(look.plants.map(({ kind }) => [kind, SHAPES[kind].geometry()]))
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide })

  const byChunk = new Map<string, SceneryItem[]>()
  for (const item of sceneryPlan(route, ground, look)) {
    const key = `${item.kind},${Math.floor(item.x / CHUNK)},${Math.floor(item.z / CHUNK)}`
    const items = byChunk.get(key)
    if (items) items.push(item)
    else byChunk.set(key, [item])
  }
  const dummy = new THREE.Object3D(), tint = new THREE.Color()
  const chunks = [...byChunk.values()].map(items => {
    const { kind } = items[0], { tints, shadow } = SHAPES[kind]
    const mesh = new THREE.InstancedMesh(geometry.get(kind), material, items.length)
    items.forEach((p, k) => {
      dummy.position.set(p.x, p.y - 0.2, p.z)
      dummy.rotation.set(0, p.turn, 0)
      dummy.scale.set(p.scale, p.scale * (0.85 + noise2(p.x, p.z) * 0.3), p.scale)
      dummy.updateMatrix()
      mesh.setMatrixAt(k, dummy.matrix)
      mesh.setColorAt(k, tint.set(tints[k % tints.length]).multiplyScalar(0.85 + noise2(p.z, p.x) * 0.45))
    })
    mesh.castShadow = shadow
    mesh.receiveShadow = true
    mesh.computeBoundingSphere()
    group.add(mesh)
    return { mesh, total: items.length, centre: mesh.boundingSphere!.center.clone() }
  })
  const grass = createGrass(group, ground, route.half)

  return {
    update(p, viewDistance) {
      for (const c of chunks) c.mesh.visible = c.centre.distanceTo(p) < viewDistance + CHUNK * 0.7
      grass.update(p)
    },
    setDensity(trees, grassCount) {
      for (const c of chunks) c.mesh.count = Math.ceil(c.total * trees)
      grass.setCount(look.grass ? grassCount : 0)
    },
    dispose() {
      scene.remove(group)
      grass.setCount(0)
      grass.dispose()
      disposeTree(group)
      material.dispose()
      geometry.forEach(g => g.dispose())
    }
  }
}

/** Grass in a square around the car. Cells wrap around, so moving only rewrites the cells that are new. */
function createGrass(group: THREE.Group, ground: Ground, half: number) {
  const geometry = tuft(), material = new THREE.MeshLambertMaterial()
  const PITCH = 0.85, dummy = new THREE.Object3D(), tint = new THREE.Color()
  const colours = [0x6b7d3c, 0xa39c5c, 0x7c8846]
  let mesh: THREE.InstancedMesh | null = null, side = 0, cx = NaN, cz = NaN
  const wrap = (a: number) => ((a % side) + side) % side

  const plant = (target: THREE.InstancedMesh, i: number, j: number) => {
    const slot = wrap(j) * side + wrap(i)
    const x = (i + noise2(i * 7.3, j * 3.1)) * PITCH, z = (j + noise2(i * 2.9, j * 8.7)) * PITCH
    const place = ground.near(x, z), y = ground.height(x, z, place?.i)
    const grows = y > SEA_LEVEL + 2.5 && Math.abs(place?.offset ?? 0) > half + 2.4 && noise2(x * 0.3, z * 0.3) > 0.28
    dummy.position.set(x, y - 0.03, z)
    dummy.rotation.y = noise2(i * 5.1, j * 5.9) * 6
    dummy.scale.setScalar(grows ? 0.7 + noise2(i * 1.7, j * 9.1) * 0.8 : 0)
    dummy.updateMatrix()
    target.setMatrixAt(slot, dummy.matrix)
    target.setColorAt(slot, tint.set(colours[Math.abs(i + j * 2) % 3]))
  }

  return {
    setCount(count: number) {
      if (mesh) {
        group.remove(mesh)
        mesh.dispose()
        mesh = null
      }
      side = Math.floor(Math.sqrt(count))
      cx = cz = NaN
      if (!side) return
      mesh = new THREE.InstancedMesh(geometry, material, side * side)
      mesh.frustumCulled = false
      mesh.receiveShadow = true
      group.add(mesh)
    },
    update(p: THREE.Vector3) {
      if (!mesh) return
      const nx = Math.round(p.x / PITCH) - (side >> 1), nz = Math.round(p.z / PITCH) - (side >> 1)
      if (nx === cx && nz === cz) return
      for (let j = nz; j < nz + side; j++) for (let i = nx; i < nx + side; i++) {
        const had = i >= cx && i < cx + side && j >= cz && j < cz + side
        if (!had) plant(mesh, i, j)
      }
      cx = nx
      cz = nz
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    },
    dispose() {
      geometry.dispose()
      material.dispose()
    }
  }
}

/** Pushes vertices around so shapes look grown, not turned on a lathe. Equal points move together. */
export function roughen(g: THREE.BufferGeometry, amount: number): THREE.BufferGeometry {
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const k = 1 + (noise2(x * 9 + y * 5 + 50, z * 9 + 50) - 0.5) * amount
    p.setXYZ(i, x * k, y + (k - 1) * 0.3, z * k)
  }
  return g
}

function painted(g: THREE.BufferGeometry, colour: (y: number, x: number, z: number) => THREE.Color): THREE.BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g
  flat.deleteAttribute('uv')
  const p = flat.attributes.position, colours = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) colour(p.getY(i), p.getX(i), p.getZ(i)).toArray(colours, i * 3)
  flat.setAttribute('color', new THREE.BufferAttribute(colours, 3))
  flat.computeVertexNormals()
  return flat
}

const grey = (v: number) => new THREE.Color().setScalar(v)

const SNOW = new THREE.Color(0.93, 0.96, 1), NEEDLES = new THREE.Color(0x2c4430)

/** With snow it brings its own colours, and its tint is close to white. */
function pine(snow = false): THREE.BufferGeometry {
  const layers = [0, 1, 2, 3, 4, 5].map(k => {
    const cone = roughen(new THREE.ConeGeometry(2.05 - k * 0.31, 2.3 - k * 0.1, 9, 2, true), 0.4)
      .translate(0, 2.1 + k * 1.22, 0)
    // Darker towards the bottom of each layer.
    return painted(cone, (y, x, z) => {
      const up = (y - 1 - k * 1.22) / 2.3
      return snow ? NEEDLES.clone().lerp(SNOW, smoothstep(0.3, 0.6, noise2(x * 2.3 + k * 9, z * 2.3) + up * 0.25)) : grey(lerp(0.72, 1.15, up))
    })
  })
  // Instances are tinted green, so the bark is strong in red to end up brown.
  const bark = snow ? new THREE.Color(0x4a382c) : new THREE.Color(1.8, 0.75, 1.1)
  const trunk = new THREE.CylinderGeometry(0.14, 0.26, 3.2, 5, 1, true).translate(0, 1.3, 0)
  return mergeGeometries([...layers, painted(trunk, () => bark)])
}

function bush(): THREE.BufferGeometry {
  const balls = [[0, 0, 0, 1], [0.8, 0.1, 0.3, 0.75], [-0.7, 0, -0.3, 0.8]]
  return mergeGeometries(balls.map(([x, y, z, r]) =>
    painted(roughen(new THREE.IcosahedronGeometry(r, 1), 0.4).translate(x, y + 0.5, z), h => grey(lerp(0.6, 1.1, h / 1.5)))))
}

function rock(snow = false): THREE.BufferGeometry {
  const stone = new THREE.Color(0x77777c)
  return painted(roughen(new THREE.IcosahedronGeometry(1.1, 1), 0.7),
    y => snow ? stone.clone().lerp(SNOW, smoothstep(0.2, 0.6, y)) : grey(1))
}

function tree(): THREE.BufferGeometry {
  const crown = [[0, 4.4, 0, 2.1], [1.3, 3.7, 0.5, 1.5], [-1.1, 3.8, -0.7, 1.6]].map(([x, y, z, r]) =>
    painted(roughen(new THREE.IcosahedronGeometry(r, 1), 0.35).translate(x, y, z), h => grey(lerp(0.6, 1.15, (h - 2) / 4.5))))
  const trunk = new THREE.CylinderGeometry(0.16, 0.26, 3, 6, 1, true).translate(0, 1.4, 0)
  return mergeGeometries([...crown, painted(trunk, () => new THREE.Color(1.5, 0.75, 1.1))])
}

/** Leaves that rise from the middle and hang over at their tips. */
function fern(): THREE.BufferGeometry {
  const points: number[] = [], LEAVES = 9
  for (let k = 0; k < LEAVES; k++) {
    const a = k / LEAVES * Math.PI * 2 + noise2(k, 3), cos = Math.cos(a), sin = Math.sin(a), long = 0.8 + noise2(k, 7) * 0.4
    const at = (r: number, y: number, side: number) => [cos * r * long - sin * side, y, sin * r * long + cos * side]
    const foot = at(0.05, 0.1, 0), left = at(0.5, 0.6, 0.16), right = at(0.5, 0.6, -0.16), tip = at(1, 0.42, 0)
    points.push(...foot, ...left, ...right, ...left, ...tip, ...right)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  return painted(g, y => grey(lerp(0.55, 1.15, y / 0.6)))
}

/** Each blade has a front and a back, both lit from above, so no blade turns dark when seen from behind. */
function tuft(): THREE.BufferGeometry {
  const points: number[] = []
  for (let k = 0; k < 11; k++) {
    const a = k * 2.4, r = 0.08 + k * 0.024, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 0.02
    const dx = Math.cos(a * 1.7) * w, dz = Math.sin(a * 1.7) * w
    const left = [x - dx, 0, z - dz], right = [x + dx, 0, z + dz], tip = [x * 1.8, 0.3 + (k * 7 % 11) * 0.03, z * 1.8]
    points.push(...left, ...right, ...tip, ...right, ...left, ...tip)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(points.map((_, i) => i % 3 === 1 ? 1 : 0), 3))
  return g
}
