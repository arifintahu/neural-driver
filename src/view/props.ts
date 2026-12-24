// Things on and beside the road: obstacles, signs, guard rail, start line and finish gantry.

import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Obstacle, ObstacleSet } from '../core/obstacles'
import { pointAt, type Route } from '../core/route'
import type { Ground } from '../core/terrain'
import type { Look } from './look'
import { roughen } from './scenery'
import { box, coloured, instances } from './shapes'
import { disposeTree } from './stage'
import { markerPoles, trackside } from './trackside'

type Height = Ground['height']

const RAIL_OFFSET = 11.4
const RAIL_CHUNK = 200
const RAIL_POST = 4
const SIGN_BEFORE = 100

export type PropsView = { update(p: THREE.Vector3, viewDistance: number): void; dispose(): void }

export function createProps(scene: THREE.Scene, route: Route, ground: Ground, obstacles: ObstacleSet, look: Look): PropsView {
  const { height } = ground
  const group = new THREE.Group()
  scene.add(group)
  const solid = new THREE.MeshLambertMaterial({ vertexColors: true })
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9c0c5, metalness: 0.7, roughness: 0.45, side: THREE.DoubleSide })

  /** What throws the headlights back. */
  const shining = new THREE.MeshBasicMaterial({ vertexColors: true })
  // A circuit repeats its obstacles on every lap, on the same ground.
  const items = obstacles.items.filter(o => !route.lap || o.s < route.startS + route.lap)
  const add = (kind: Obstacle['kind'], shape: () => THREE.BufferGeometry, size?: (o: Obstacle) => [number, number, number],
    material: THREE.Material = solid) => {
    const some = items.filter(o => o.kind === kind)
    if (some.length) group.add(instances(shape(), material, some, size && (k => size(some[k]))))
  }
  add('cone', cone)
  add('barrier', barrier)
  if (look.lamps) {
    add('cone', coneBand, undefined, shining)
    add('barrier', barrierBands, undefined, shining)
  }
  add('rock', () => boulder(look.road === 'snow'), o => [o.r, o.r, o.r])
  add('drift', snowdrift, o => [o.r, o.r, o.r])
  for (const lying of logs(items)) group.add(new THREE.Mesh(lying, solid))
  for (const g of obstacles.groups) {
    if (g.kind === 'roadworks') group.add(sign(route, height, Math.max(0, g.fromS - SIGN_BEFORE), solid))
  }

  const rails: { object: THREE.Object3D; centre: THREE.Vector3 }[] = []
  if (look.sea) for (let s = 0; s < route.length; s += RAIL_CHUNK) {
    const object = rail(route, height, s, Math.min(route.length, s + RAIL_CHUNK), steel)
    const mid = pointAt(route, s + RAIL_CHUNK / 2, 0)
    rails.push({ object, centre: new THREE.Vector3(mid.x, mid.y, mid.z) })
    group.add(object)
  }

  if (look.road === 'circuit') group.add(...trackside(route, ground, solid))
  if (look.road === 'snow') group.add(...markerPoles(route, ground, solid, look.lamps ? shining : null))
  group.add(startLine(route), gantry(route, height, solid))
  group.traverse(o => { if (o instanceof THREE.Mesh && o.material === solid) o.castShadow = o.receiveShadow = true })

  return {
    update(p, viewDistance) {
      for (const r of rails) r.object.visible = r.centre.distanceTo(p) < viewDistance
    },
    dispose() {
      scene.remove(group)
      disposeTree(group)
      for (const m of [solid, steel, shining]) m.dispose()
    }
  }
}

function cone(): THREE.BufferGeometry {
  const ring = (top: number, bottom: number, h: number, y: number, hex: number) =>
    coloured(new THREE.CylinderGeometry(top, bottom, h, 14).translate(0, y, 0), hex)
  return mergeGeometries([
    box(0.54, 0.06, 0.54, 0, 0.03, 0, 0x2a2a2a),
    ring(0.145, 0.2, 0.25, 0.18, 0xf0531c),
    ring(0.105, 0.145, 0.18, 0.395, 0xf4f4f0),
    ring(0.07, 0.105, 0.16, 0.565, 0xf0531c),
    ring(0.03, 0.07, 0.2, 0.745, 0xf0531c)
  ])
}

const coneBand = () => coloured(new THREE.CylinderGeometry(0.108, 0.148, 0.17, 14, 1, true).translate(0, 0.395, 0), 0xe6ecf2)

const barrierBands = () => mergeGeometries([0, 2, 4].flatMap(k => [
  box(0.19, 0.28, 0.07, -0.5 + k * 0.2, 0.98, 0, 0xc4351f), box(0.19, 0.28, 0.07, -0.3 + k * 0.2, 0.98, 0, 0xe6ecf2)
]))

function barrier(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (const [y, h] of [[0.98, 0.3], [0.52, 0.22]]) {
    for (let k = 0; k < 6; k++) parts.push(box(0.2, h, 0.06, -0.5 + k * 0.2, y, 0, k % 2 ? 0xf4f4f0 : 0xd8321c))
  }
  for (const x of [-0.5, 0.5]) {
    parts.push(box(0.07, 1.1, 0.07, x, 0.55, 0.06, 0x888888), box(0.09, 0.07, 0.7, x, 0.035, 0, 0x555555))
  }
  return mergeGeometries(parts)
}

/** A rock on the road with a radius of 1. */
function boulder(snowy: boolean): THREE.BufferGeometry {
  const g = roughen(new THREE.IcosahedronGeometry(1, 2), 0.5), dark = coloured(g, snowy ? 0x5a5a60 : 0x8b8272)
  const p = dark.attributes.position, colour = dark.attributes.color, top = new THREE.Color(snowy ? 0xeef3f8 : 0x6f7a4a)
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.62) colour.setXYZ(i, top.r, top.g, top.b)
  dark.computeVertexNormals()
  return dark.translate(0, 0.25, 0)
}

/** Snow blown together, with a darker side and twigs so that it stands out from the road. */
function snowdrift(): THREE.BufferGeometry {
  const heap = coloured(roughen(new THREE.SphereGeometry(1.05, 14, 8), 0.25).scale(1, 0.62, 1), 0xf4f8fc)
  const p = heap.attributes.position, colour = heap.attributes.color, shade = new THREE.Color(0x8fa6c0)
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.26) colour.setXYZ(i, shade.r, shade.g, shade.b)
  const twig = (x: number, z: number, lean: number) =>
    coloured(new THREE.CylinderGeometry(0.02, 0.035, 0.9, 5).rotateZ(lean).translate(x, 0.7, z), 0x4a382c)
  heap.computeVertexNormals()
  return mergeGeometries([heap, twig(0.2, 0.1, 0.5), twig(-0.1, -0.3, -0.35), twig(0.05, 0.35, 0.15)])
}

/** The parts of a log lie in one line across the road. Each log is one trunk with cut ends. */
function logs(items: Obstacle[]): THREE.BufferGeometry[] {
  const groups = new Map<number, Obstacle[]>()
  for (const o of items) if (o.kind === 'log') groups.set(o.group, [...groups.get(o.group) ?? [], o])
  return [...groups.values()].map(parts => {
    const a = parts[0], b = parts[parts.length - 1], { r } = a, long = Math.hypot(a.x - b.x, a.z - b.z) + r * 2
    const lying = (g: THREE.BufferGeometry, hex: number) => coloured(g.rotateZ(Math.PI / 2), hex)
    const trunk = mergeGeometries([
      lying(new THREE.CylinderGeometry(r, r * 1.08, long, 12, 6, true), 0x5b4029),
      ...[-1, 1].map(end => lying(new THREE.CylinderGeometry(r, r, 0.02, 12).translate(0, end * long / 2, 0), 0xc9a06c)),
      box(0.09, 0.5, 0.09, long * 0.2, r + 0.2, 0, 0x5b4029)
    ])
    return trunk.rotateY(a.heading).translate((a.x + b.x) / 2, (a.y + b.y) / 2 + r, (a.z + b.z) / 2)
  })
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function sign(route: Route, height: Height, s: number, post: THREE.Material): THREE.Group {
  const face = canvasTexture(256, 320, g => {
    g.lineJoin = 'round'
    g.beginPath()
    g.moveTo(128, 24)
    g.lineTo(238, 214)
    g.lineTo(18, 214)
    g.closePath()
    g.fillStyle = '#ffffff'
    g.fill()
    g.lineWidth = 26
    g.strokeStyle = '#d63a1e'
    g.stroke()
    g.fillStyle = '#14202b'
    g.fillRect(118, 92, 20, 66)
    g.beginPath()
    g.arc(128, 180, 11, 0, 7)
    g.fill()
    g.fillStyle = '#ffffff'
    g.fillRect(8, 246, 240, 66)
    g.fillStyle = '#14202b'
    g.font = '800 44px Overpass, sans-serif'
    g.textAlign = 'center'
    g.fillText('Roadworks', 128, 294, 226)
  })
  const group = new THREE.Group(), p = pointAt(route, s, -6.2)
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.875),
    new THREE.MeshLambertMaterial({ map: face, alphaTest: 0.5, side: THREE.DoubleSide }))
  plate.position.set(0, 2.2, -0.05)
  plate.rotation.y = Math.PI
  const pole = new THREE.Mesh(box(0.08, 3, 0.08, 0, 1.5, 0, 0x8d949a), post)
  plate.castShadow = pole.castShadow = true
  group.add(plate, pole)
  group.position.set(p.x, height(p.x, p.z), p.z)
  group.rotation.y = p.heading
  return group
}

function rail(route: Route, height: Height, from: number, to: number, steel: THREE.Material): THREE.Group {
  const profile = [[0, 0.42], [0.07, 0.5], [0, 0.6], [0.07, 0.7], [0, 0.78]]
  const positions: number[] = [], index: number[] = [], posts = []
  const count = (to - from) / RAIL_POST
  for (let k = 0; k <= count; k++) {
    const s = from + k * RAIL_POST, base = pointAt(route, s, RAIL_OFFSET), y = height(base.x, base.z)
    if (k < count) posts.push({ ...base, y })
    for (const [inwards, up] of profile) {
      const p = pointAt(route, s, RAIL_OFFSET - 0.06 - inwards)
      positions.push(p.x, y + up, p.z)
    }
    if (k === 0) continue
    for (let j = 0; j < profile.length - 1; j++) {
      const b = k * profile.length + j, a = b - profile.length
      index.push(a, a + 1, b, a + 1, b + 1, b)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const strip = new THREE.Mesh(geometry, steel)
  strip.castShadow = strip.receiveShadow = true
  const group = new THREE.Group()
  group.add(strip, instances(new THREE.BoxGeometry(0.13, 1.1, 0.09).translate(0, 0.25, 0), steel, posts))
  return group
}

function startLine(route: Route): THREE.Mesh {
  const s = route.startS + 3, p = pointAt(route, s, 0)
  const slope = (pointAt(route, s + 1, 0).y - pointAt(route, s - 1, 0).y) / 2
  const chequers = canvasTexture(512, 64, g => {
    for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) {
      g.fillStyle = (x + y) % 2 ? '#2b3035' : '#f4f4f0'
      g.fillRect(x * 32, y * 32, 32, 32)
    }
  })
  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(route.half * 2 - 0.7, 0.9).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ map: chequers, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))
  line.position.set(p.x, p.y + 0.02, p.z)
  line.rotation.set(-Math.atan(slope), p.heading, 0, 'YXZ')
  line.receiveShadow = true
  return line
}

function gantry(route: Route, height: Height, solid: THREE.Material): THREE.Group {
  const p = pointAt(route, route.finishS, 0), group = new THREE.Group(), away = Math.max(11.5, route.half + 7.4)
  const beam = away * 2 + 0.4
  const parts = [box(beam, 0.3, 0.3, 0, 6.9, 0, 0x14202b), box(beam, 0.3, 0.3, 0, 5.3, 0, 0x14202b)]
  for (const side of [-1, 1]) {
    // Right is -x once the gantry is turned to face along the road.
    const foot = pointAt(route, route.finishS, side * away), low = height(foot.x, foot.z) - p.y - 0.5
    parts.push(box(0.4, 7 - low, 0.4, -side * away, (7 + low) / 2, 0, 0x14202b))
  }
  const frame = new THREE.Mesh(mergeGeometries(parts), solid)
  const text = canvasTexture(1024, 144, g => {
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, 1024, 144)
    g.fillStyle = '#14202b'
    for (let x = 0; x < 8; x++) for (let y = 0; y < 4; y++) {
      if ((x + y) % 2 === 0) continue
      g.fillRect(x * 36, y * 36, 36, 36)
      g.fillRect(736 + x * 36, y * 36, 36, 36)
    }
    g.font = '900 112px Overpass, sans-serif'
    g.textAlign = 'center'
    g.fillText('Finish', 512, 112)
  })
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.4), new THREE.MeshLambertMaterial({ map: text }))
  banner.position.set(0, 6.1, -0.2)
  banner.rotation.y = Math.PI
  frame.castShadow = true
  group.add(frame, banner)
  group.position.set(p.x, p.y, p.z)
  group.rotation.y = p.heading
  return group
}
