// Builds a car from its shape. Inside `shell`, x is forward and z is across the car.

import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { CarSpec } from '../core/cars'
import { clamp, lerp, smoothstep, wrapPi } from '../core/math'
import { G, type CarState } from '../core/vehicle'
import { SHAPES, type CarShape, type Point } from './carShapes'
import { createCockpit, type Cockpit, type Seat } from './cockpit'
import { disposeTree } from './stage'

export type CarModel = {
  object: THREE.Group
  update(car: CarState, speed: number, dt: number): void
  setColour(colour: string): void
  /** Lights on, for the night. */
  setLamps(on: boolean): void
  /** The tail lamps shine through the fog, as strongly as `opacity`. */
  setTailsInFog(opacity: number): void
  /** Where the driver's eyes are. */
  eye: Seat
  /** Shows the inside instead of the outside. The shadow on the road stays. */
  setInside(on: boolean): void
  dispose(): void
}

export function interpolateCar(prev: CarState, next: CarState, t: number): CarState {
  const mid = { ...next }
  for (const k of ['x', 'y', 'z', 'u', 'v', 'r', 'pitch', 'roll', 'steer'] as const) mid[k] = lerp(prev[k], next[k], t)
  mid.h = prev.h + wrapPi(next.h - prev.h) * t
  return mid
}

/** A ghost is see-through and has no shadow. */
export function createCarModel(spec: CarSpec, colour: string, ghost = false): CarModel {
  const shape = SHAPES[spec.id], { wheel, lamps, tails } = shape, arch = wheel.radius + 0.07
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
  /** Takes the place of the paint while the player sits inside. */
  const hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
  type Part = keyof typeof materials
  const parts: Record<Part, THREE.BufferGeometry[]> = { paint: [], glass: [], trim: [], alloy: [], lamp: [], tail: [], plate: [] }
  const w = spec.width, half = w / 2, bend = bends(shape, half)
  const front = Math.max(...shape.body.map(p => p[0])), rear = -front, sill = shape.body[0][1]
  const axles = [-spec.toRear + 0.05, spec.toFront + 0.05]
  const box = (part: Part, l: number, h: number, d: number, x: number, y: number, z: number, turn = 0) =>
    parts[part].push(new THREE.BoxGeometry(l, h, d).rotateY(turn).translate(x, y, z))

  parts.paint.push(bend.body(extrude(bodyShape(shape, axles, arch), w)))
  parts.glass.push(bend.cabin(extrude(rounded(shape.cabin, 0.12), w * 0.94)))
  for (const side of [-1, 1]) parts.paint.push(bend.cabin(pillars(shape, side * half * 0.94)))
  parts.paint.push(bend.cabin(extrude(rounded(shape.roof, 0.05), w * 0.955)))

  box('trim', front * 2 - 0.46, 0.3, w * 0.76, 0, sill + 0.02, 0)
  const belt = shape.cabin[0][1]
  for (const side of [-1, 1]) {
    const z = side * half
    box('trim', axles[1] - axles[0] - arch * 2, 0.13, 0.05, (axles[0] + axles[1]) / 2, sill + 0.04, z * 0.98)
    for (const x of shape.doors) box('trim', 0.012, belt - sill - 0.12, 0.012, x, (belt + sill) / 2 + 0.07, z * 0.998)
    for (const [x, y] of shape.handles) box('trim', 0.19, 0.03, 0.03, x, y, z * 0.985)
    box('paint', 0.15, 0.13, 0.2, shape.mirror[0], shape.mirror[1], side * (half + 0.05))
    for (const x of axles) {
      parts.trim.push(new THREE.TorusGeometry(arch + 0.01, shape.flare, 8, 24, Math.PI).translate(x, wheel.radius, z * 0.975))
    }
    if (lamps.round) {
      const disc = (part: Part, r: number, x: number) =>
        parts[part].push(new THREE.CylinderGeometry(r, r, 0.06, 24).rotateZ(Math.PI / 2).translate(x, lamps.y, z * lamps.across))
      disc('trim', lamps.wide + 0.03, front + 0.03)
      disc('lamp', lamps.wide, front - lamps.back)
    } else {
      box('lamp', 0.16, lamps.tall, lamps.wide, front - lamps.back, lamps.y, z * lamps.across, -side * 0.36 * shape.round)
    }
    box('tail', 0.1, tails.tall, tails.wide, rear + tails.back, tails.y, z * tails.across, side * 0.24 * shape.round)
  }
  if (tails.bar) box('tail', 0.05, 0.03, w * 0.5, rear + 0.015, tails.y + 0.03, 0)
  shape.grille.forEach((y, k) => box('trim', 0.12, k ? 0.1 : 0.15, w * (k ? 0.5 : 0.4), front - (k ? 0.085 : 0.065) + (shape.round < 0.8 ? 0.06 : 0.03), y, 0))
  box('trim', 0.12, 0.2, w * 0.74, rear + 0.07, sill + 0.1, 0)
  box('plate', 0.03, 0.12, 0.5, rear + (shape.spare ? -0.03 : 0.01), shape.plate, shape.spare ? half * 0.55 : 0)
  for (const { part, size: [l, h, d], at: [x, y, z], both, lean = 0 } of shape.extras) {
    for (const side of both ? [-1, 1] : [1]) {
      parts[part].push(new THREE.BoxGeometry(l, h, d).rotateZ(lean).translate(x, y, side * (both ? z * half : z)))
    }
  }
  if (shape.spare) {
    const at = (g: THREE.BufferGeometry) => g.rotateY(Math.PI / 2).translate(rear + 0.02 - 0.13, shape.spare!, 0)
    parts.trim.push(at(tyreGeometry(wheel.radius * 0.9, 0.2)))
    parts.alloy.push(at(rimGeometry(wheel.radius * 0.9, 0.2)))
  }

  const object = new THREE.Group(), body = new THREE.Group(), shell = new THREE.Group(), chassis = new THREE.Group()
  object.rotation.order = 'YXZ'
  shell.rotation.y = chassis.rotation.y = -Math.PI / 2
  for (const part of Object.keys(parts) as Part[]) if (parts[part].length) shell.add(mesh(merged(parts[part]), materials[part]))
  body.add(shell)
  object.add(body, chassis)

  const wheels = axles.flatMap((x, axle) => {
    const wide = axle ? wheel.front : wheel.rear, tyre = tyreGeometry(wheel.radius, wide), rim = rimGeometry(wheel.radius, wide)
    return [-1, 1].map(side => {
      const hub = new THREE.Group(), spin = new THREE.Group()
      hub.name = 'wheel'
      spin.add(mesh(tyre, materials.trim), mesh(rim, materials.alloy))
      hub.position.set(x, wheel.radius, side * (half - wide / 2 - 0.01))
      hub.add(spin)
      chassis.add(hub)
      return { hub, spin, steers: axle === 1 }
    })
  })

  if (ghost) {
    Object.values(materials).forEach(m => Object.assign(m, { transparent: true, opacity: 0.55 }))
    object.traverse(part => { part.castShadow = false })
  }

  const eye: Seat = [...shape.eye, half * shape.narrow * 0.5]
  let cockpit: Cockpit | null = null
  /** Only built when somebody gets in. */
  const createInside = () => {
    const [glassX] = shape.cabin[shape.cabin.length - 1]
    const mirrors = [-1, 1].map(side => new THREE.BoxGeometry(0.15, 0.13, 0.2).translate(shape.mirror[0], shape.mirror[1], side * (half + 0.05)))
    const inside = createCockpit(spec, shape, eye, [
      ...[-1, 1].map(side => bend.cabin(pillars(shape, side * half * 0.94))), bend.cabin(extrude(rounded(shape.roof, 0.05), w * 0.955))
    ], merged([bend.body(extrude(bonnetShape(shape, glassX - 0.15), w)), ...mirrors]), materials.paint)
    inside.object.rotation.y = -Math.PI / 2
    object.add(inside.object)
    return inside
  }

  let lastSpeed: number | null = null, tail = 0.35
  let squat = 0, lean = 0
  return {
    object, eye,
    update(car, speed, dt) {
      cockpit?.update(car)
      object.position.set(car.x, car.y, car.z)
      object.rotation.set(-car.pitch, car.h, car.roll)
      for (const { hub, spin, steers } of wheels) {
        if (steers) hub.rotation.y = -car.steer
        spin.rotation.z -= speed / wheel.radius * dt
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
    setTailsInFog(opacity) { Object.assign(materials.tail, { fog: false, transparent: true, opacity }) },
    setInside(on) {
      if (on === (cockpit?.object.visible ?? false)) return
      cockpit ??= createInside()
      cockpit.object.visible = on
      // Hidden like this, the car still throws its shadow. The bonnet needs the paint.
      for (const [part, material] of Object.entries(materials)) if (part !== 'paint') material.colorWrite = material.depthWrite = !on
      shell.children.forEach(m => { if ((m as THREE.Mesh).material === (on ? materials.paint : hidden)) (m as THREE.Mesh).material = on ? hidden : materials.paint })
    },
    setColour(next) { materials.paint.color.set(next) },
    dispose() {
      disposeTree(object)
      Object.values(materials).forEach(m => m.dispose())
      hidden.dispose()
      cockpit?.dispose()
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
function bodyShape({ body, wheel: { radius } }: CarShape, axles: number[], arch: number): THREE.Shape {
  const sill = body[0][1], nose = body[body.length - 1][1], rear = body[0][0], long = body[body.length - 1][0] - rear
  const outline: Point[] = rounded(body, 0.16).getPoints(10).filter(p => p.y > Math.max(sill, nose) + 0.004).map(p => [p.x, p.y])
  for (const axle of [axles[1], axles[0]]) {
    const bottom = lerp(sill, nose, (axle - rear) / long), start = Math.asin(clamp((bottom - radius) / arch, -1, 1))
    for (let k = 0; k <= 18; k++) {
      const a = lerp(start, Math.PI - start, k / 18)
      outline.push([axle + Math.cos(a) * arch, radius + Math.sin(a) * arch])
    }
  }
  const shape = new THREE.Shape()
  outline.forEach((p, i) => i ? shape.lineTo(...p) : shape.moveTo(...p))
  shape.closePath()
  return shape
}

/** The part of the body in front of `from`. */
function bonnetShape({ body }: CarShape, from: number): THREE.Shape {
  const ahead = body.filter(p => p[0] > from), before = body.filter(p => p[0] <= from).pop()!
  const y = lerp(before[1], ahead[0][1], (from - before[0]) / (ahead[0][0] - before[0]))
  return rounded([[from, ahead[ahead.length - 1][1]], [from, y], ...ahead], 0.16)
}

function extrude(shape: THREE.Shape, width: number, bevel = 0.045, steps = 14): THREE.BufferGeometry {
  const depth = width - bevel * 2
  return new THREE.ExtrudeGeometry(shape, {
    depth, steps, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 10
  }).translate(0, 0, -depth / 2)
}

/** The painted frame around the side windows. */
function pillars({ cabin, windows }: CarShape, z: number): THREE.BufferGeometry {
  const frame = rounded(cabin, 0.12)
  for (const window of windows) frame.holes.push(new THREE.Path(rounded(window, 0.05).getPoints(5)))
  return new THREE.ExtrudeGeometry(frame, {
    depth: 0.02, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1, curveSegments: 8
  }).translate(0, 0, z - 0.01)
}

function bends({ body, cabin, roof, narrow, round }: CarShape, half: number) {
  const front = Math.max(...body.map(p => p[0])), belt = cabin[0][1], top = Math.max(...roof.map(p => p[1]))
  const middle = (Math.min(...cabin.map(p => p[0])) + Math.max(...cabin.map(p => p[0]))) / 2
  return {
    /** Rounds the body off towards the bumpers and the sills. */
    body: (g: THREE.BufferGeometry) => bend(g, half, (x, y, z, q) => {
      const nose = smoothstep(front - 1.3, front, x) * round, tail = (1 - smoothstep(-front, 1.1 - front, x)) * round
      return [
        x - nose * q ** 3 * 0.34 + tail * q ** 3 * 0.24,
        y - q ** 3 * 0.05 * smoothstep(belt - 0.13, belt + 0.12, y),
        z * (1 - nose * 0.09 - tail * 0.06) * (1 - 0.05 * smoothstep(belt - 0.23, belt + 0.17, y) - 0.05 * (1 - smoothstep(0.25, 0.6, y)))
      ]
    }),
    /** Leans the cabin sides inwards and curves the windscreen. */
    cabin: (g: THREE.BufferGeometry) => bend(g, half, (x, y, z, q) => [
      x - q ** 2.4 * 0.16 * round * (x - middle) / 1.4, y, z * lerp(0.95, narrow, smoothstep(0, 1, (y - belt) / (top - belt)))
    ])
  }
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

function tyreGeometry(r: number, w: number): THREE.BufferGeometry {
  const profile = [[0.66, -0.5], [0.93, -0.5], [0.99, -0.36], [1, -0.2], [1, 0.2], [0.99, 0.36], [0.93, 0.5], [0.66, 0.5]]
  return new THREE.LatheGeometry(profile.map(([a, b]) => new THREE.Vector2(a * r, b * w)), 32).rotateX(Math.PI / 2)
}

function rimGeometry(r: number, w: number): THREE.BufferGeometry {
  const list: THREE.BufferGeometry[] = []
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
