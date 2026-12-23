// Ground tiles built around the car, and the road surface on top of them.

import * as THREE from 'three'
import { fbm, noise2, rng, smoothstep } from '../core/math'
import { pointAt, type Route } from '../core/route'
import type { Ground } from '../core/terrain'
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

/** Heights for one tile. Vertices are the grid row by row, then a skirt that hangs below each edge. */
export function tileGeometry(ground: Ground, tx: number, tz: number, step: number): TileGeometry {
  const n = Math.round(TILE / step), side = n + 1, wide = side + 2
  const heights = new Float32Array(wide * wide)
  for (let j = 0; j < wide; j++) for (let i = 0; i < wide; i++) {
    heights[j * wide + i] = visibleHeight(ground, tx * TILE + (i - 1) * step, tz * TILE + (j - 1) * step)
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
function visibleHeight(ground: Ground, x: number, z: number): number {
  const place = ground.near(x, z)
  const under = place ? 1 - smoothstep(4.4, 6.6, Math.abs(place.offset)) : 0
  return ground.height(x, z, place?.i) - under * 0.18
}

const GRASS_A = new THREE.Color(0x66773a), GRASS_B = new THREE.Color(0x87894f)
const ROCK = new THREE.Color(0x9a8c78), SAND = new THREE.Color(0xc9b58c), VERGE = new THREE.Color(0xa0906c)

function tileColours(ground: Ground, g: TileGeometry): Float32Array {
  const out = new Float32Array(g.positions.length), c = new THREE.Color()
  for (let k = 0; k < out.length; k += 3) {
    const x = g.positions[k], y = g.positions[k + 1], z = g.positions[k + 2]
    c.copy(GRASS_A).lerp(GRASS_B, smoothstep(0.3, 0.7, fbm(x * 0.06, z * 0.06, 3)))
    c.lerp(ROCK, (1 - smoothstep(0.72, 0.88, g.normals[k + 1])) * 0.9)
    c.lerp(SAND, 1 - smoothstep(1.2, 2.8, y))
    const place = ground.near(x, z)
    if (place) c.lerp(VERGE, 0.7 * (1 - smoothstep(5.5, 7.5, Math.abs(place.offset))))
    c.multiplyScalar(0.82 + 0.3 * noise2(x * 0.45, z * 0.45))
    out[k] = c.r
    out[k + 1] = c.g
    out[k + 2] = c.b
  }
  return out
}

export type GroundView = { update(p: THREE.Vector3, viewDistance: number): void; dispose(): void }

export function createGroundView(scene: THREE.Scene, route: Route, ground: Ground): GroundView {
  const group = new THREE.Group()
  scene.add(group)
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
  /** A tile that was found to be under the sea is remembered as null. */
  const tiles = new Map<string, { tx: number; tz: number; mesh: THREE.Mesh | null }>()
  const last = new THREE.Vector3(Infinity, 0, 0)

  const build = (tx: number, tz: number) => {
    const centre = ground.near((tx + 0.5) * TILE, (tz + 0.5) * TILE)
    // Half a tile's diagonal is 71 m.
    const step = centre && Math.abs(centre.offset) < FINE_WITHIN + 71 ? FINE : COARSE
    const g = tileGeometry(ground, tx, tz, step)
    if (g.highest < SEABED) return null
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(g.positions, 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(g.normals, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(tileColours(ground, g), 3))
    geometry.setIndex(new THREE.BufferAttribute(g.index, 1))
    const mesh = new THREE.Mesh(geometry, material)
    mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }

  const chunks = roadChunks(route)
  group.add(...chunks.map(c => c.mesh))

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

/** Road cross-section: gravel shoulder, tarmac, gravel shoulder. */
const PROFILE: [offset: number, drop: number][] = [[-5.8, 0.24], [-4.3, 0], [0, 0], [4.3, 0], [5.8, 0.24]]
const ROAD_WIDTH = 11.6

function roadChunks(route: Route): { mesh: THREE.Mesh; centre: THREE.Vector3 }[] {
  const material = new THREE.MeshLambertMaterial({ map: roadTexture() })
  const per = ROAD_CHUNK / route.ds, chunks = []
  for (let from = 0; from < route.n - 1; from += per) {
    const to = Math.min(route.n - 1, from + per)
    const positions: number[] = [], uvs: number[] = [], index: number[] = []
    for (let i = from; i <= to; i++) {
      for (const [offset, drop] of PROFILE) {
        const p = pointAt(route, i * route.ds, offset)
        positions.push(p.x, p.y - drop, p.z)
        uvs.push(offset / ROAD_WIDTH + 0.5, i * route.ds / 10)
      }
      if (i === from) continue
      const row = (i - from) * PROFILE.length
      for (let k = 1; k < PROFILE.length; k++) {
        const b = row - PROFILE.length + k, a = b - 1, d = row + k, c = d - 1
        index.push(a, b, c, b, d, c)
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(geometry, material)
    mesh.receiveShadow = true
    const mid = pointAt(route, (from + to) / 2 * route.ds, 0)
    chunks.push({ mesh, centre: new THREE.Vector3(mid.x, mid.y, mid.z) })
  }
  return chunks
}

/** Ten metres of road: shoulders, tarmac, edge lines and one 4 m centre dash. */
function roadTexture(): THREE.CanvasTexture {
  const w = 512, h = 512, canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  const x = (offset: number) => (offset / ROAD_WIDTH + 0.5) * w
  const width = (metres: number) => metres / ROAD_WIDTH * w
  g.fillStyle = '#9a8c6c'
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#55575a'
  g.fillRect(x(-4.2), 0, width(8.4), h)
  for (const track of [-2.8, -1.2, 1.2, 2.8]) {
    const shade = g.createLinearGradient(x(track - 0.6), 0, x(track + 0.6), 0)
    shade.addColorStop(0, 'rgba(40,42,46,0)')
    shade.addColorStop(0.5, 'rgba(40,42,46,.3)')
    shade.addColorStop(1, 'rgba(40,42,46,0)')
    g.fillStyle = shade
    g.fillRect(x(track - 0.6), 0, width(1.2), h)
  }
  const grain = rng(1)
  for (let k = 0; k < 26000; k++) {
    const v = 40 + grain() * 130
    g.fillStyle = `rgba(${v},${v},${v},.16)`
    g.fillRect(grain() * w, grain() * h, 1 + grain(), 1 + grain() * 1.5)
  }
  g.fillStyle = '#e9e9e4'
  for (const edge of [-3.75, 3.75]) g.fillRect(x(edge - 0.08), 0, width(0.16), h)
  g.fillRect(x(-0.07), 0, width(0.14), h * 0.4)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}
