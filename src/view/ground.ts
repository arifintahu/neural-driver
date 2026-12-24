// Ground tiles built around the car, and the road surface on top of them.

import * as THREE from 'three'
import { fbm, noise2, smoothstep } from '../core/math'
import { drawnStations, pointAt, type Route } from '../core/route'
import type { Ground } from '../core/terrain'
import { paved, type Look } from './look'
import { roadTexture } from './roadTexture'
import { disposeTree } from './stage'

export const TILE = 100
const FINE = 2.5
const COARSE = 10
const FINE_WITHIN = 60
const SKIRT = 2
const ROAD_CHUNK = 200
/** Tiles entirely below this are hidden by the sea. */
const SEABED = -4

export type TileGeometry = { positions: Float32Array; normals: Float32Array; index: Uint32Array; highest: number }

/** Heights for one tile. The road reaches `edge` metres from its middle. Vertices are the grid row by row, then a skirt that hangs below each edge. */
export function tileGeometry(ground: Ground, tx: number, tz: number, step: number, edge = 4): TileGeometry {
  const n = Math.round(TILE / step), side = n + 1, wide = side + 2
  const heights = new Float32Array(wide * wide)
  for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) {
    heights[j * wide + i] = visibleHeight(ground, tx * TILE + (i - 1) * step, tz * TILE + (j - 1) * step, edge)
  }
  const h = (i: number, j: number) => heights[(j + 1) * wide + i + 1]

  const count = side * side + 4 * side
  const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3)
  const index: number[] = []
  const normal = new THREE.Vector3()
  let k = 0, highest = -Infinity
  const put = (i: number, j: number, drop: number) => {
    positions.set([tx * TILE + i * step, h(i, j) - drop, tz * TILE + j * step], k * 3)
    normal.set(h(i - 1, j) - h(i + 1, j), 2 * step, h(i, j - 1) - h(i, j + 1)).normalize()
    normals.set([normal.x, normal.y, normal.z], k * 3)
    highest = Math.max(highest, h(i, j))
    return k++
  }
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) put(i, j, 0)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * side + i
    index.push(a, a + side, a + 1, a + 1, a + side, a + side + 1)
  }
  const edges: ((t: number) => [number, number])[] = [t => [t, 0], t => [t, n], t => [0, t], t => [n, t]]
  for (const edge of edges) for (let t = 0; t < side; t++) {
    const [i, j] = edge(t), low = put(i, j, SKIRT)
    if (t === 0) continue
    const [pi, pj] = edge(t - 1), a = pj * side + pi, b = j * side + i
    index.push(a, b, low, a, low, low - 1)
  }
  return { positions, normals, index: Uint32Array.from(index), highest }
}

/** The ground dips slightly under the road, so the two surfaces never fight for the same pixel. */
function visibleHeight(ground: Ground, x: number, z: number, edge: number): number {
  const place = ground.near(x, z)
  const under = place ? 1 - smoothstep(edge + 0.4, edge + 2.6, Math.abs(place.offset)) : 0
  return ground.height(x, z, place?.i) - under * 0.18
}

const SAND = new THREE.Color(0xc9b58c)

function tileColours(ground: Ground, g: TileGeometry, { land, sea }: Look, edge: number): Float32Array {
  const a = new THREE.Color(land.a), b = new THREE.Color(land.b), steep = new THREE.Color(land.steep)
  const verge = new THREE.Color(land.verge), from = edge + land.vergeWidth
  const out = new Float32Array(g.positions.length), c = new THREE.Color()
  for (let k = 0; k < out.length; k += 3) {
    const x = g.positions[k], y = g.positions[k + 1], z = g.positions[k + 2]
    c.copy(a).lerp(b, smoothstep(0.3, 0.7, fbm(x * 0.06, z * 0.06, 3)))
    c.lerp(steep, (1 - smoothstep(0.72, 0.88, g.normals[k + 1])) * 0.9)
    if (sea) c.lerp(SAND, 1 - smoothstep(1.2, 2.8, y))
    const place = ground.near(x, z)
    if (place) c.lerp(verge, land.vergeStrength * (1 - smoothstep(from, from + 2, Math.abs(place.offset))))
    c.multiplyScalar(0.82 + 0.3 * noise2(x * 0.45, z * 0.45))
    out[k] = c.r
    out[k + 1] = c.g
    out[k + 2] = c.b
  }
  return out
}

export type GroundView = { update(p: THREE.Vector3, viewDistance: number): void; dispose(): void }

export function createGroundView(scene: THREE.Scene, route: Route, ground: Ground, look: Look): GroundView {
  const group = new THREE.Group(), edge = paved(route)
  scene.add(group)
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
  /** A tile that was found to be under the sea is remembered as null. */
  const tiles = new Map<string, { tx: number; tz: number; mesh: THREE.Mesh | null }>()
  const last = new THREE.Vector3(Infinity, 0, 0)

  const build = (tx: number, tz: number) => {
    const centre = ground.near((tx + 0.5) * TILE, (tz + 0.5) * TILE)
    // Half a tile's diagonal is 71 m.
    const step = centre && Math.abs(centre.offset) < FINE_WITHIN + 71 ? FINE : COARSE
    const g = tileGeometry(ground, tx, tz, step, edge)
    if (look.sea && g.highest < SEABED) return null
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(g.positions, 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(g.normals, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(tileColours(ground, g, look, edge), 3))
    geometry.setIndex(new THREE.BufferAttribute(g.index, 1))
    const mesh = new THREE.Mesh(geometry, material)
    mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }

  const chunks = roadChunks(route, look)
  group.add(...chunks.map(c => c.mesh), ...route.ice.map(([from, to]) => icePatch(route, from, to)))

  return {
    update(p, viewDistance) {
      const cx = p.x / TILE - 0.5, cz = p.z / TILE - 0.5, reach = viewDistance / TILE + 0.7
      const wanted: { away: number; tx: number; tz: number }[] = []
      for (let tz = Math.ceil(cz - reach); tz <= cz + reach; tz++) {
        for (let tx = Math.ceil(cx - reach); tx <= cx + reach; tx++) {
          const away = Math.hypot(tx - cx, tz - cz)
          if (away <= reach && !tiles.has(`${tx},${tz}`)) wanted.push({ away, tx, tz })
        }
      }
      // Building a tile takes a few milliseconds, so while driving do one per frame, nearest first.
      // At the start, and when the car jumps back there, the player would see the gaps, so build them all.
      const jumped = last.distanceTo(p) > TILE
      last.copy(p)
      wanted.sort((a, b) => a.away - b.away)
      for (const { tx, tz } of jumped ? wanted : wanted.slice(0, 1)) {
        tiles.set(`${tx},${tz}`, { tx, tz, mesh: build(tx, tz) })
      }

      for (const [key, { tx, tz, mesh }] of tiles) {
        if (Math.hypot(tx - cx, tz - cz) <= reach + 1.5) continue
        if (mesh) {
          group.remove(mesh)
          mesh.geometry.dispose()
        }
        tiles.delete(key)
      }
      for (const c of chunks) c.mesh.visible = c.centre.distanceTo(p) < viewDistance + ROAD_CHUNK
    },
    dispose() {
      scene.remove(group)
      disposeTree(group)
      material.dispose()
    }
  }
}

/** Road cross-section, from the left: shoulder, road, shoulder. The shoulders slope down into the ground. */
const profile = (edge: number): [offset: number, drop: number][] =>
  [[-edge - 1.8, 0.24], [-edge - 0.3, 0], [0, 0], [edge + 0.3, 0], [edge + 1.8, 0.24]]

function roadChunks(route: Route, look: Look): { mesh: THREE.Mesh; centre: THREE.Vector3 }[] {
  const edge = paved(route), width = (edge + 1.8) * 2, map = roadTexture(look.road, width, look.land.verge)
  // A wet road is darker and reflects the sky.
  const material = look.wet
    ? new THREE.MeshStandardMaterial(look.road === 'dirt' ? { map, color: 0xc4bdb4, roughness: 0.6 } : { map, color: 0x9ea3a8, roughness: 0.32 })
    : new THREE.MeshLambertMaterial({ map })
  const per = ROAD_CHUNK / route.ds, last = drawnStations(route) - 1, chunks = []
  for (let from = 0; from < last; from += per) {
    const to = Math.min(last, from + per)
    const mesh = new THREE.Mesh(strip(route, from, to, profile(edge), width), material)
    mesh.receiveShadow = true
    const mid = pointAt(route, (from + to) / 2 * route.ds, 0)
    chunks.push({ mesh, centre: new THREE.Vector3(mid.x, mid.y, mid.z) })
  }
  return chunks
}

/** A strip that follows the road from one station to another. */
function strip(route: Route, from: number, to: number, across: [offset: number, drop: number][], width: number): THREE.BufferGeometry {
  const positions: number[] = [], uvs: number[] = [], index: number[] = []
  for (let i = from; i <= to; i++) {
    for (const [offset, drop] of across) {
      const p = pointAt(route, i * route.ds, offset)
      positions.push(p.x, p.y - drop, p.z)
      uvs.push(offset / width + 0.5, i * route.ds / 10)
    }
    if (i === from) continue
    const row = (i - from) * across.length
    for (let k = 1; k < across.length; k++) {
      const b = row - across.length + k, a = b - 1, d = row + k, c = d - 1
      index.push(a, b, c, b, d, c)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

/** Blue-grey and glossy, so that it can be seen from far enough away. It fades out at its edges. */
function icePatch(route: Route, from: number, to: number): THREE.Mesh {
  const a = Math.ceil(from / route.ds), b = Math.floor(to / route.ds), { half } = route
  const across: [number, number][] = [-1, -0.8, 0, 0.8, 1].map(k => [k * half, -0.015])
  const geometry = strip(route, a, b, across, half * 2), colours: number[] = []
  for (let i = a; i <= b; i++) for (const side of [0.2, 1, 1, 1, 0.2]) {
    const ends = smoothstep(0, 3, Math.min(i - a, b - i) * route.ds)
    colours.push(1, 1, 1, side * ends * 0.8)
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 4))
  const ice = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    color: 0x6f94b4, roughness: 0.12, metalness: 0.1, vertexColors: true, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  }))
  ice.receiveShadow = true
  return ice
}
