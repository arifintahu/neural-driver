// The crossover, built from its side profile. Inside `shell`, x is forward and z is across the car.

import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { CarSpec } from '../core/cars'
import { clamp, lerp, smoothstep, wrapPi } from '../core/math'
import { G, type CarState } from '../core/vehicle'
import { disposeTree } from './stage'

export type CarModel = {
  object: THREE.Group
  update(car: CarState, speed: number, dt: number): void
  setColour(colour: string): void
  /** Lights on, for the night. */
  setLamps(on: boolean): void
  dispose(): void
}

export function interpolateCar(prev: CarState, next: CarState, t: number): CarState {
  const mid = { ...next }
  for (const k of ['x', 'y', 'z', 'u', 'v', 'r', 'pitch', 'roll', 'steer'] as const) mid[k] = lerp(prev[k], next[k], t)
  mid.h = prev.h + wrapPi(next.h - prev.h) * t
  return mid
}

type Point = [x: number, y: number]

const WHEEL = 0.36
const WHEEL_WIDTH = 0.235
const ARCH = WHEEL + 0.07
/** Side profile from the rear bumper, over the top, to the front bumper, for a 4.36 m long car. */
const BODY: Point[] = [
  [-2.1, 0.4], [-2.18, 0.72], [-2.1, 1.03], [-0.4, 1], [0.95, 1], [1.7, 0.92], [2.1, 0.78], [2.18, 0.6], [2.12, 0.36]
]
const CABIN: Point[] = [[-2.02, 0.98], [-1.72, 1.42], [-1.2, 1.57], [-0.1, 1.6], [0.3, 1.54], [1.18, 0.95]]
const PROFILE_LENGTH = 4.36
const ROOF = 1.58
const SIDE_WINDOWS: [rear: number, front: number][] = [[-1.55, -1.12], [-1.02, -0.24], [-0.14, 0.62]]

/** A ghost is see-through and has no shadow. */
export function createCarModel(spec: CarSpec, colour: string, ghost = false): CarModel {
  const materials = {
    paint: new THREE.MeshPhysicalMaterial({
      color: colour, roughness: 0.4, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide
    }),
    glass: new THREE.MeshStandardMaterial({ color: 0x10181e, roughness: 0.08, metalness: 0.2, envMapIntensity: 1.2 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.75 }),
    alloy: new THREE.MeshStandardMaterial({ color: 0xc2c7cb, metalness: 0.8, roughness: 0.3 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4f8ff, emissiveIntensity: 0.9, roughness: 0.2 }),
    tail: new THREE.MeshStandardMaterial({ color: 0x9c120b, emissive: 0xff1a0a, emissiveIntensity: 0.35, roughness: 0.25 }),
    plate: new THREE.MeshStandardMaterial({ color: 0xf4f3ea, roughness: 0.6 })
  }
  type Part = Exclude<keyof typeof materials, 'alloy'>
  const parts: Record<Part, THREE.BufferGeometry[]> = { paint: [], glass: [], trim: [], lamp: [], tail: [], plate: [] }
  const w = spec.width, half = w / 2
  const front = PROFILE_LENGTH / 2, rear = -front
  const axles = [-spec.toRear + 0.05, spec.toFront + 0.05]
  const box = (part: Part, l: number, h: number, d: number, x: number, y: number, z: number, turn = 0) =>
    parts[part].push(new THREE.BoxGeometry(l, h, d).rotateY(turn).translate(x, y, z))

  parts.paint.push(shapeBody(extrude(bodyShape(axles), w), half))
  parts.glass.push(shapeCabin(extrude(rounded(CABIN, 0.12), w * 0.94), half))
  for (const side of [-1, 1]) {
    parts.paint.push(shapeCabin(pillars(side * half * 0.94), half))
  }
  parts.paint.push(shapeCabin(extrude(rounded([
    [-1.84, 1.3], [-1.76, 1.46], [-1.24, 1.61], [-0.1, 1.645], [0.24, 1.59], [0.3, 1.52], [-0.1, 1.54], [-1.2, 1.5]
  ], 0.05), w * 0.955), half))

  box('trim', 3.9, 0.3, w * 0.76, 0, 0.42, 0)
  for (const side of [-1, 1]) {
    const z = side * half
    box('trim', axles[1] - axles[0] - ARCH * 2, 0.13, 0.05, (axles[0] + axles[1]) / 2, 0.44, z * 0.98)
    for (const x of [-1.06, -0.19]) box('trim', 0.012, 0.46, 0.012, x, 0.76, z * 0.998)
    for (const x of [-0.92, -0.02]) box('trim', 0.19, 0.03, 0.03, x, 0.87, z * 0.985)
    box('paint', 0.15, 0.13, 0.2, 0.72, 1.05, side * (half + 0.05))
    for (const x of axles) {
      parts.trim.push(new THREE.TorusGeometry(ARCH + 0.01, 0.04, 8, 24, Math.PI).translate(x, WHEEL, z * 0.975))
    }
    box('lamp', 0.16, 0.075, 0.34, front - 0.19, 0.73, z * 0.68, -side * 0.36)
    box('tail', 0.1, 0.13, 0.4, rear + 0.09, 0.86, z * 0.68, side * 0.24)
  }
  box('tail', 0.05, 0.03, w * 0.5, rear + 0.015, 0.89, 0)
  box('trim', 0.1, 0.17, w * 0.4, front - 0.055, 0.6, 0)
  box('trim', 0.12, 0.1, w * 0.5, front - 0.085, 0.43, 0)
  box('trim', 0.12, 0.2, w * 0.74, rear + 0.07, 0.5, 0)
  box('plate', 0.03, 0.12, 0.5, rear + 0.01, 0.7, 0)

  const object = new THREE.Group(), body = new THREE.Group(), shell = new THREE.Group(), chassis = new THREE.Group()
  object.rotation.order = 'YXZ'
  shell.rotation.y = chassis.rotation.y = -Math.PI / 2
  shell.scale.x = spec.length / PROFILE_LENGTH
  for (const part of Object.keys(parts) as Part[]) shell.add(mesh(merged(parts[part]), materials[part]))
  body.add(shell)
  object.add(body, chassis)

  const tyre = tyreGeometry(), rim = rimGeometry()
  const wheels = axles.flatMap((x, axle) => [-1, 1].map(side => {
    const hub = new THREE.Group(), spin = new THREE.Group()
    spin.add(mesh(tyre, materials.trim), mesh(rim, materials.alloy))
    hub.position.set(x, WHEEL, side * (half - WHEEL_WIDTH / 2 - 0.01))
    hub.add(spin)
    chassis.add(hub)
    return { hub, spin, steers: axle === 1 }
  }))

  if (ghost) {
    Object.values(materials).forEach(m => Object.assign(m, { transparent: true, opacity: 0.55 }))
    object.traverse(part => { part.castShadow = false })
  }

  let lastSpeed: number | null = null, tail = 0.35
  let squat = 0, lean = 0
  return {
    object,
    update(car, speed, dt) {
      object.position.set(car.x, car.y, car.z)
      object.rotation.set(-car.pitch, car.h, car.roll)
      for (const { hub, spin, steers } of wheels) {
        if (steers) hub.rotation.y = -car.steer
        spin.rotation.z -= speed / WHEEL * dt
      }
      if (dt <= 0) return
      const pull = lastSpeed === null ? 0 : clamp((speed - lastSpeed) / dt, -G, G)
      lastSpeed = speed
      const settle = 1 - Math.exp(-dt / 0.12)
      squat += (pull * 0.0035 - squat) * settle
      lean += (clamp(speed * car.r, -G, G) * 0.006 - lean) * settle
      // The body leans out of a bend and dips its nose under braking.
      body.rotation.set(-squat, 0, -lean)
      const braking = pull < -1.5
      materials.tail.emissiveIntensity = braking ? 2.6 : tail
    },
    setLamps(on) {
      tail = on ? 1.3 : 0.35
      materials.tail.emissiveIntensity = tail
      materials.lamp.emissiveIntensity = on ? 3 : 0.9
    },
    setColour(next) { materials.paint.color.set(next) },
    dispose() {
      disposeTree(object)
      Object.values(materials).forEach(m => m.dispose())
    }
  }
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material)
  m.castShadow = m.receiveShadow = true
  return m
}

const merged = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g))

/** A closed shape with its corners rounded off by `cut` metres. */
function rounded(points: Point[], cut: number): THREE.Shape {
  const shape = new THREE.Shape(), n = points.length
  const towards = (a: Point, b: Point): Point => {
    const k = Math.min(0.45, cut / Math.hypot(b[0] - a[0], b[1] - a[1]))
    return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]
  }
  points.forEach((p, i) => {
    const from = towards(p, points[(i + n - 1) % n]), to = towards(p, points[(i + 1) % n])
    if (i) shape.lineTo(...from)
    else shape.moveTo(...from)
    shape.quadraticCurveTo(p[0], p[1], to[0], to[1])
  })
  shape.closePath()
  return shape
}

/** The body profile with a wheel arch cut out over each axle. */
function bodyShape(axles: number[]): THREE.Shape {
  const sill = BODY[0][1], nose = BODY[BODY.length - 1][1]
  const outline: Point[] = rounded(BODY, 0.16).getPoints(10).filter(p => p.y > sill + 0.004).map(p => [p.x, p.y])
  for (const axle of [axles[1], axles[0]]) {
    const bottom = lerp(sill, nose, (axle + 2) / 4), start = Math.asin((bottom - WHEEL) / ARCH)
    for (let k = 0; k <= 18; k++) {
      const a = lerp(start, Math.PI - start, k / 18)
      outline.push([axle + Math.cos(a) * ARCH, WHEEL + Math.sin(a) * ARCH])
    }
  }
  const shape = new THREE.Shape()
  outline.forEach((p, i) => i ? shape.lineTo(...p) : shape.moveTo(...p))
  shape.closePath()
  return shape
}

function extrude(shape: THREE.Shape, width: number, bevel = 0.045, steps = 14): THREE.BufferGeometry {
  const depth = width - bevel * 2
  return new THREE.ExtrudeGeometry(shape, {
    depth, steps, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 10
  }).translate(0, 0, -depth / 2)
}

/** The painted frame around the side windows. */
function pillars(z: number): THREE.BufferGeometry {
  const frame = rounded(CABIN, 0.12)
  for (const [from, to] of SIDE_WINDOWS) {
    const rearTop = Math.max(from, -1.42), frontTop = Math.min(to, 0.2)
    frame.holes.push(new THREE.Path(rounded([[from, 1.05], [to, 1.05], [frontTop, 1.46], [rearTop, 1.46]], 0.05).getPoints(5)))
  }
  return new THREE.ExtrudeGeometry(frame, {
    depth: 0.02, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1, curveSegments: 8
  }).translate(0, 0, z - 0.01)
}

/** Rounds the body off towards the bumpers and the sills. */
function shapeBody(g: THREE.BufferGeometry, half: number): THREE.BufferGeometry {
  return bend(g, half, (x, y, z, q) => {
    const nose = smoothstep(0.88, 2.18, x), tail = 1 - smoothstep(-2.18, -1.08, x)
    return [
      x - nose * q ** 3 * 0.34 + tail * q ** 3 * 0.24,
      y - q ** 3 * 0.05 * smoothstep(0.85, 1.1, y),
      z * (1 - nose * 0.09 - tail * 0.06) * (1 - 0.05 * smoothstep(0.75, 1.15, y) - 0.05 * (1 - smoothstep(0.25, 0.6, y)))
    ]
  })
}

/** Leans the cabin sides inwards and curves the windscreen. */
function shapeCabin(g: THREE.BufferGeometry, half: number): THREE.BufferGeometry {
  return bend(g, half, (x, y, z, q) => [
    x - q ** 2.4 * 0.16 * (x + 0.65) / 1.4, y, z * lerp(0.95, 0.76, smoothstep(0, 1, (y - 0.98) / (ROOF - 0.98)))
  ])
}

function bend(
  g: THREE.BufferGeometry, half: number, move: (x: number, y: number, z: number, q: number) => [number, number, number]
): THREE.BufferGeometry {
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i)
    p.setXYZ(i, ...move(p.getX(i), p.getY(i), z, Math.min(1.1, Math.abs(z) / half)))
  }
  g.computeVertexNormals()
  return g
}

function tyreGeometry(): THREE.BufferGeometry {
  const r = WHEEL, w = WHEEL_WIDTH
  const profile = [[0.66, -0.5], [0.93, -0.5], [0.99, -0.36], [1, -0.2], [1, 0.2], [0.99, 0.36], [0.93, 0.5], [0.66, 0.5]]
  return new THREE.LatheGeometry(profile.map(([a, b]) => new THREE.Vector2(a * r, b * w)), 32).rotateX(Math.PI / 2)
}

function rimGeometry(): THREE.BufferGeometry {
  const r = WHEEL, w = WHEEL_WIDTH, list: THREE.BufferGeometry[] = []
  for (const side of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      list.push(new THREE.BoxGeometry(r * 0.6, r * 0.2, 0.03).translate(r * 0.36, 0, 0)
        .rotateZ(k / 5 * Math.PI * 2).translate(0, 0, side * w * 0.38))
    }
    list.push(new THREE.TorusGeometry(r * 0.67, 0.018, 6, 32).translate(0, 0, side * w * 0.42))
  }
  list.push(new THREE.CylinderGeometry(r * 0.3, r * 0.3, w * 0.7, 20).rotateX(Math.PI / 2))
  return merged(list)
}
