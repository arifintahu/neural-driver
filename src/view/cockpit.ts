// The inside of a car, for the view from the driver's seat. As in the car model, x is forward and z is to the right.

import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { CarSpec } from '../core/cars'
import { clamp } from '../core/math'
import type { CarState } from '../core/vehicle'
import type { CarShape } from './carShapes'
import { box, coloured } from './shapes'

export type Cockpit = {
  object: THREE.Group
  update(car: CarState): void
  dispose(): void
}
/** Forward, up and right from the middle of the car on the ground. */
export type Seat = [number, number, number]

const ROOF = 0x55595e, TRIM = 0x24272b, DARK = 0x111316, SCREEN = 0x0b1c2c
/** How much further the steering wheel turns than the front wheels. */
const STEERING = 5
/** The needle goes from the lower left over the top to the lower right. */
const DIAL = { from: 2.2, to: -2.2, topSpeed: 250 / 3.6 }

/** `frame` is the inside of the pillars and the roof. The bonnet and the outside mirrors are in the car's paint. */
export function createCockpit(
  spec: CarSpec, shape: CarShape, [seatX, seatY, seatZ]: Seat, frame: THREE.BufferGeometry[], painted: THREE.BufferGeometry, paint: THREE.Material
): Cockpit {
  const half = spec.width / 2, inner = half * 0.94, belt = shape.cabin[0][1], sill = shape.body[0][1]
  const [glassX, glassY] = shape.cabin[shape.cabin.length - 1]
  const near = Math.min(seatX + 0.62, glassX - 0.2), top = Math.min(belt, glassY + 0.03)
  const materials = {
    trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }),
    tub: new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.95, side: THREE.BackSide }),
    // Shines by itself, so that it can be read at night.
    glow: new THREE.MeshBasicMaterial({ color: 0xdfe9f2 }),
    needle: new THREE.MeshBasicMaterial({ color: 0xff5a36 })
  }
  const object = new THREE.Group()
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = object) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.receiveShadow = material === materials.trim || material === paint
    parent.add(mesh)
    return mesh
  }

  const profile = new THREE.Shape()
  const points = [[near + 0.06, sill], [near, top - 0.16], [near + 0.03, top - 0.05], [near + 0.1, top - 0.02], [glassX, top - 0.03], [glassX, sill]]
  points.forEach(([x, y], i) => i ? profile.lineTo(x, y) : profile.moveTo(x, y))
  const dash = new THREE.ExtrudeGeometry(profile, { depth: inner * 2, bevelEnabled: false }).translate(0, 0, -inner)
  const parts = [
    coloured(dash, TRIM), ...frame.map(g => coloured(g, ROOF)),
    // The hood over the dial, and a screen in the middle.
    box(0.14, 0.02, 0.26, near + 0.09, top + 0.035, seatZ, DARK),
    box(0.02, 0.15, 0.3, near - 0.005, top - 0.12, 0, SCREEN)
  ]
  add(mergeGeometries(parts.map(plain)), materials.trim)
  // Everything below the windows. Only its inside is drawn, so it is open to the eye.
  add(new THREE.BoxGeometry(glassX - seatX + 1, belt - sill, inner * 2).translate((glassX + seatX - 1) / 2, (belt + sill) / 2, 0), materials.tub)
  add(painted, paint)

  const dial = new THREE.Group(), needle = new THREE.Group()
  dial.position.set(near - 0.002, top - 0.05, seatZ)
  // The face looks back at the driver.
  dial.rotation.y = -Math.PI / 2
  add(coloured(new THREE.CircleGeometry(0.075, 32), DARK), materials.trim, dial)
  for (let k = 0; k <= 10; k++) {
    const a = DIAL.from + (DIAL.to - DIAL.from) * k / 10
    add(new THREE.PlaneGeometry(0.004, k % 5 ? 0.009 : 0.016).translate(0, 0.064, 0.002).rotateZ(a), materials.glow, dial)
  }
  add(new THREE.PlaneGeometry(0.006, 0.062).translate(0, 0.026, 0.004), materials.needle, needle)
  dial.add(needle)
  object.add(dial)

  // Lies in the plane across the car, and leans towards the driver.
  const column = new THREE.Group(), wheel = new THREE.Group()
  column.position.set(near - 0.13, top - 0.13, seatZ)
  column.rotation.order = 'YXZ'
  column.rotation.set(-0.35, -Math.PI / 2, 0)
  const rim = [
    coloured(new THREE.TorusGeometry(0.175, 0.016, 10, 40), DARK),
    coloured(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 20).rotateX(Math.PI / 2), TRIM),
    box(0.3, 0.032, 0.014, 0, 0, 0, TRIM), box(0.032, 0.15, 0.014, 0, -0.09, 0, TRIM),
    // Shows how far it is turned.
    coloured(new THREE.TorusGeometry(0.175, 0.0175, 10, 6, 0.2).rotateZ(Math.PI / 2 - 0.1), 0xf7a900)
  ]
  add(mergeGeometries(rim.map(plain)), materials.trim, wheel)
  column.add(wheel)
  object.add(column)

  return {
    object,
    update(car) {
      wheel.rotation.z = -car.steer * STEERING
      needle.rotation.z = DIAL.from + (DIAL.to - DIAL.from) * clamp(Math.abs(car.u) / DIAL.topSpeed, 0, 1)
    },
    dispose() { Object.values(materials).forEach(m => m.dispose()) }
  }
}

/** Only parts with the same data can be put together. */
function plain(g: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(name)) g.deleteAttribute(name)
  return g
}
