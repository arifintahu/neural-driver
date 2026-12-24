// Draws on the road what each sensor sees. One set of buffers is filled again for every picture.

import * as THREE from 'three'
import type { Drive } from '../core/drive'
import { pointAt } from '../core/route'
import {
  BEAMS, beamAngle, bodies, cameraRange, CLOSE_RANGE, CLOSE_RAYS, closeRay, eyes, FIELD, LIDAR_RANGE, lidarRange,
  RADAR_ANGLE, RADAR_RANGE, radarTarget, readInputs, type SensorId, type Sensors
} from '../core/sensors'

export type RoadView = 'road' | 'distances' | 'lidar' | 'camera' | 'radar' | 'close'
/** 'reach' shows how far all sensors reach that are on, for the sensor screen. */
export type ViewId = RoadView | 'reach'
export type SensorView = {
  show(id: ViewId, d: Drive, on: Sensors): void
  dispose(): void
}

const NEEDS: Partial<Record<ViewId, SensorId>> = { distances: 'lidar', lidar: 'lidar', camera: 'camera', radar: 'radar', close: 'close' }
const MOST_QUADS = 3000, MOST_POINTS = 4000
/** Above the ground, so that it is not hidden by it. */
const LIFT = 0.12
const STEP = 4
const DISTANCE_CLOSE = 10, CLOSE_CLOSE = 2
/** How far the camera looks to each side, only for drawing. */
const CAMERA_ANGLE = 32 * Math.PI / 180
const LIDAR_RAYS = 360

const colour = (hex: number) => new THREE.Color(hex)
const SEES = colour(0x9cc6ff), ORANGE = colour(0xff8a00), WHITE = colour(0xffffff), BLUE = colour(0x0a5bd3), DARK = colour(0x14202b)

export function createSensorView(scene: THREE.Scene): SensorView {
  const group = new THREE.Group()
  const quads = buffers(MOST_QUADS * 4), index = new Uint32Array(MOST_QUADS * 6)
  for (let q = 0; q < MOST_QUADS; q++) index.set([0, 1, 2, 0, 2, 3].map(k => q * 4 + k), q * 6)
  quads.geometry.setIndex(new THREE.BufferAttribute(index, 1))
  const dots = buffers(MOST_POINTS)
  const look = { vertexColors: true, transparent: true, depthWrite: false, fog: false, toneMapped: false }
  const lines = new THREE.Mesh(quads.geometry, new THREE.MeshBasicMaterial({ ...look, side: THREE.DoubleSide }))
  const points = new THREE.Points(dots.geometry, new THREE.PointsMaterial({ ...look, size: 0.12 }))
  const label = createLabel()
  lines.name = 'lines'
  points.name = 'points'
  lines.frustumCulled = points.frustumCulled = false
  group.add(lines, points, label.sprite)
  group.visible = false
  scene.add(group)

  let d: Drive
  const height = (x: number, z: number) => d.ground.height(x, z, d.place.i) + LIFT

  type Corner = [x: number, y: number, z: number]
  function quad(a: Corner, b: Corner, c: Corner, e: Corner, col: THREE.Color, alpha: number) {
    if (quads.count + 4 > MOST_QUADS * 4) return
    for (const [x, y, z] of [a, b, c, e]) quads.add(x, y, z, col, alpha)
  }
  /** A strip on the ground. It is cut into pieces, so that it follows the ground. */
  function strip(x1: number, z1: number, x2: number, z2: number, wide: number, col: THREE.Color, alpha = 1) {
    const long = Math.hypot(x2 - x1, z2 - z1)
    if (long < 0.01) return
    const n = Math.ceil(long / STEP), sx = (z2 - z1) / long * wide / 2, sz = -(x2 - x1) / long * wide / 2
    let ax = x1, az = z1, ay = height(ax, az)
    for (let k = 1; k <= n; k++) {
      const bx = x1 + (x2 - x1) * k / n, bz = z1 + (z2 - z1) * k / n, by = height(bx, bz)
      quad([ax - sx, ay, az - sz], [ax + sx, ay, az + sz], [bx + sx, by, bz + sz], [bx - sx, by, bz - sz], col, alpha)
      ax = bx; az = bz; ay = by
    }
  }
  const ray = (angle: number, from: number, to: number, wide: number, col: THREE.Color, alpha = 1) => {
    const { x, z } = d.car, sin = Math.sin(angle), cos = Math.cos(angle)
    strip(x + sin * from, z + cos * from, x + sin * to, z + cos * to, wide, col, alpha)
  }
  /** An area on the ground around the car's nose, `half` radians to each side, with its border. */
  function sector(half: number, range: number, col: THREE.Color, alpha: number) {
    const { x, z, h } = d.car, across = Math.max(4, Math.ceil(half * 14)), along = Math.ceil(range / STEP)
    const at = (i: number, k: number): Corner => {
      const a = h - half + 2 * half * i / across, r = range * k / along, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r
      return [px, height(px, pz), pz]
    }
    for (let i = 0; i < across; i++) {
      for (let k = 0; k < along; k++) quad(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), col, alpha)
      const [ax, , az] = at(i, along), [bx, , bz] = at(i + 1, along)
      strip(ax, az, bx, bz, 0.3, col)
    }
    if (half < Math.PI) for (const side of [-1, 1]) ray(h + side * half, 0, range, 0.3, col)
  }
  /** A frame that stands upright and faces the car. */
  function frame(x: number, z: number, wide: number, tall: number, col: THREE.Color) {
    const y = height(x, z) - LIFT, sx = -Math.cos(d.car.h), sz = Math.sin(d.car.h), t = 0.08
    const bar = (a: number, b: number, low: number, high: number) =>
      quad([x + sx * a, y + low, z + sz * a], [x + sx * b, y + low, z + sz * b], [x + sx * b, y + high, z + sz * b], [x + sx * a, y + high, z + sz * a], col, 1)
    const half = wide / 2
    bar(-half, half, 0, t)
    bar(-half, half, tall - t, tall)
    bar(-half, -half + t, 0, tall)
    bar(half - t, half, 0, tall)
  }

  const draw: Record<Exclude<ViewId, 'road'>, (on: Sensors) => void> = {
    distances() {
      const inputs = readInputs(d)
      for (let b = 0; b < BEAMS; b++) {
        const distance = Math.min(inputs[b] * LIDAR_RANGE, lidarRange(d.route.spec.weather)), near = distance < DISTANCE_CLOSE && inputs[b] < 1
        ray(beamAngle(d.car.h, b), 0, distance, 0.14, near ? ORANGE : SEES, inputs[b] < 1 ? 1 : 0.4)
      }
    },
    lidar() {
      // Off the road it sees nothing, like the AI.
      if (Math.abs(d.place.offset) > d.route.half) return
      const range = lidarRange(d.route.spec.weather), near = bodies(d, range + 3)
      const edge = eyes(d, range, []), any = eyes(d, range, near)
      let lastX = Infinity, lastZ = Infinity
      for (let k = 0; k < LIDAR_RAYS; k++) {
        const a = d.car.h + FIELD / 2 - k / (LIDAR_RAYS - 1) * FIELD, distance = any(a)
        if (distance >= range) continue
        const x = d.car.x + Math.sin(a) * distance, z = d.car.z + Math.cos(a) * distance
        const hit = distance < edge(a) ? near.find(o => Math.hypot(o.x - x, o.z - z) < o.r + 0.05) : null
        // Rays to something near are so close together that the points would become a band.
        if (Math.hypot(x - lastX, z - lastZ) < (hit ? 0.18 : 0.45)) continue
        lastX = x
        lastZ = z
        const y = height(x, z), rows = !hit ? 3 : hit.kind === 'car' ? 8 : 5
        for (let row = 0; row < rows; row++) dots.add(x, y + row * 0.2, z, hit ? ORANGE : SEES, 1)
      }
    },
    camera() {
      const { route, place, car } = d, range = cameraRange(route.spec.weather)
      const seen = (x: number, z: number) => {
        const dx = x - car.x, dz = z - car.z, long = Math.hypot(dx, dz)
        return long < range && dx * Math.sin(car.h) + dz * Math.cos(car.h) > long * Math.cos(CAMERA_ANGLE)
      }
      for (const side of [-route.half, route.half]) {
        for (let s = place.s; s < Math.min(place.s + range, route.length - 2); s += 2) {
          const a = pointAt(route, s, side), b = pointAt(route, s + 2, side)
          if (seen(a.x, a.z)) strip(a.x, a.z, b.x, b.z, 0.22, WHITE)
        }
      }
      // Where the road goes next. The AI only gets its direction, and nothing about cones or cars.
      const next = pointAt(route, Math.min(place.s + range, route.length - 2), 0)
      strip(car.x, car.z, next.x, next.z, 0.16, SEES)
    },
    radar() {
      sector(RADAR_ANGLE, RADAR_RANGE, SEES, 0.22)
      const target = radarTarget(d)
      if (!target) return
      const { x, z } = target.car
      frame(x, z, 2.5, 2, ORANGE)
      label.sprite.position.set(x, height(x, z) + 3, z)
      label.write(`${Math.round(target.distance)} m`)
      label.sprite.visible = true
    },
    close() {
      const inputs = readInputs(d)
      for (let k = 0; k < CLOSE_RAYS; k++) {
        const { angle, body } = closeRay(d.car.h, d.spec, k), distance = inputs[20 + k] * CLOSE_RANGE
        ray(angle, body, body + distance, 0.12, distance < CLOSE_CLOSE ? ORANGE : SEES)
      }
    },
    reach(on) {
      if (on.lidar) sector(FIELD / 2, LIDAR_RANGE, BLUE, 0.26)
      if (on.camera) sector(CAMERA_ANGLE, cameraRange('clear'), WHITE, 0.3)
      if (on.radar) sector(RADAR_ANGLE, RADAR_RANGE, DARK, 0.45)
      if (on.close) sector(Math.PI, CLOSE_RANGE, ORANGE, 0.5)
    }
  }

  return {
    show(id, drive, on) {
      const sensor = NEEDS[id]
      group.visible = id !== 'road' && (!sensor || on[sensor])
      if (!group.visible || id === 'road') return
      d = drive
      quads.count = dots.count = 0
      label.sprite.visible = false
      draw[id](on)
      quads.done(quads.count / 4 * 6)
      dots.done(dots.count)
    },
    dispose() {
      scene.remove(group)
      for (const { geometry, material } of [lines, points]) {
        geometry.dispose()
        material.dispose()
      }
      label.sprite.material.map!.dispose()
      label.sprite.material.dispose()
    }
  }
}

/** Positions and colours that are written again and again. */
function buffers(size: number) {
  const geometry = new THREE.BufferGeometry()
  const position = new THREE.BufferAttribute(new Float32Array(size * 3), 3).setUsage(THREE.DynamicDrawUsage)
  const color = new THREE.BufferAttribute(new Float32Array(size * 4), 4).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', color)
  geometry.setDrawRange(0, 0)
  const list = {
    geometry, count: 0,
    add(x: number, y: number, z: number, { r, g, b }: THREE.Color, alpha: number) {
      if (list.count >= size) return
      position.setXYZ(list.count, x, y, z)
      color.setXYZW(list.count++, r, g, b, alpha)
    },
    done(drawn: number) {
      geometry.setDrawRange(0, drawn)
      for (const a of [position, color]) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, list.count * a.itemSize)
        a.needsUpdate = true
      }
    }
  }
  return list
}

/** The distance on a sign above a car. It keeps its size on the screen. */
function createLabel() {
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d')!
  canvas.width = 256
  canvas.height = 96
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture, sizeAttenuation: false, depthTest: false, fog: false, toneMapped: false, transparent: true
  }))
  sprite.name = 'marker'
  sprite.scale.set(0.14, 0.0525, 1)
  sprite.visible = false
  let written = ''
  return {
    sprite,
    write(text: string) {
      if (text === written) return
      written = text
      pen.clearRect(0, 0, 256, 96)
      pen.fillStyle = '#14202b'
      pen.beginPath()
      pen.roundRect(0, 0, 256, 96, 20)
      pen.fill()
      pen.fillStyle = '#fff'
      pen.font = '800 60px Overpass, sans-serif'
      pen.textAlign = 'center'
      pen.textBaseline = 'middle'
      pen.fillText(text, 128, 52)
      texture.needsUpdate = true
    }
  }
}
