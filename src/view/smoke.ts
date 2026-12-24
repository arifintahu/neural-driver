// Smoke and dust from the rear wheels when the car slides.

import * as THREE from 'three'
import type { CarSpec } from '../core/cars'
import { clamp } from '../core/math'
import type { RouteSpec } from '../core/route'
import type { Surface } from '../core/surface'
import type { CarState } from '../core/vehicle'

export type Smoke = {
  /** `amount` is 0 to 1, from `smokeAmount`. */
  update(car: CarState, spec: CarSpec, amount: number, surface: Surface, dt: number): void
  clear(): void
  dispose(): void
}

const ROOM = 120
/** Seconds that a puff can be seen, and puffs a second for each wheel. */
const LIFE = 1.2, RATE = 45
const COLOURS: Record<Surface, number> = {
  tarmac: 0xe4e6e8, kerb: 0xe4e6e8, gravel: 0xcbb894, grass: 0x9c8a62, dirt: 0xa98560, snow: 0xffffff, ice: 0xffffff
}
const NIGHT = 0.3

/** How much the rear tyres smoke: from sliding sideways, or from locked wheels. */
export function smokeAmount(car: CarState, spec: CarSpec, handbrake: number): number {
  const sideways = clamp((Math.abs(car.v - spec.toRear * car.r) - 1.5) / 4, 0, 1)
  const locked = handbrake * clamp((Math.abs(car.u) - 3) / 10, 0, 1) * 0.6
  return Math.max(sideways, locked)
}

export function createSmoke(scene: THREE.Scene, weather: RouteSpec['weather'], reducedMotion: boolean): Smoke {
  const quad = new THREE.PlaneGeometry(1, 1), geometry = new THREE.InstancedBufferGeometry()
  geometry.index = quad.index
  geometry.setAttribute('position', quad.attributes.position)
  const buffer = (size: number) => new THREE.InstancedBufferAttribute(new Float32Array(ROOM * size), size).setUsage(THREE.DynamicDrawUsage)
  /** Where a puff is, its colour, and its age from 0 to 1. */
  const at = buffer(3), colour = buffer(3), age = buffer(1)
  geometry.setAttribute('at', at)
  geometry.setAttribute('colour', colour)
  geometry.setAttribute('age', age)
  geometry.instanceCount = 0

  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 at, colour; attribute float age; varying vec2 corner; varying vec4 look;
      void main() {
        vec4 p = viewMatrix * vec4(at, 1.0);
        // Thin close to the camera, so that it never hides the road.
        float near = smoothstep(1.0, 3.5, -p.z), size = mix(0.7, 3.4, sqrt(age));
        look = vec4(colour, 0.5 * (1.0 - age) * (1.0 - age) * near);
        p.xy += position.xy * size;
        // Grows upwards, because a puff that reaches into the ground gets a hard edge.
        p.y += size * 0.42;
        corner = position.xy * 2.0;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `varying vec2 corner; varying vec4 look;
      void main() {
        float a = look.a * smoothstep(1.0, 0.1, length(corner));
        if (a < 0.004) discard;
        gl_FragColor = vec4(look.rgb, a);
        #include <colorspace_fragment>
      }`
  })
  const mesh = new THREE.Mesh(geometry, material), tint = new THREE.Color()
  mesh.frustumCulled = false
  mesh.visible = false
  scene.add(mesh)

  let count = 0, owed = 0, made = 0
  const rate = reducedMotion ? RATE / 4 : RATE

  const add = (car: CarState, spec: CarSpec, side: number) => {
    // When it is full, the oldest one makes room. The order in memory does not matter.
    const i = count < ROOM ? count++ : made % ROOM
    // Evenly spread without random numbers.
    const spread = made++ * 0.618 % 1 - 0.5
    const sin = Math.sin(car.h), cos = Math.cos(car.h), across = side * spec.width / 2 + spread * 0.3
    at.setXYZ(i, car.x - sin * spec.toRear - cos * across, car.y + 0.05 + spread * 0.1, car.z - cos * spec.toRear + sin * across)
    colour.setXYZ(i, tint.r, tint.g, tint.b)
    age.setX(i, 0)
  }

  return {
    update(car, spec, amount, surface, dt) {
      for (let i = count - 1; i >= 0; i--) {
        const next = age.getX(i) + dt / LIFE
        if (next < 1) {
          age.setX(i, next)
          at.setY(i, at.getY(i) + 0.4 * dt)
          continue
        }
        // The last one takes the place of a puff that is gone.
        const last = --count
        at.copyAt(i, at, last)
        colour.copyAt(i, colour, last)
        age.copyAt(i, age, last)
      }
      owed = amount > 0 ? owed + amount * rate * dt : 0
      if (owed >= 1) tint.set(COLOURS[surface]).multiplyScalar(weather === 'night' ? NIGHT : 1)
      for (; owed >= 1; owed--) for (const side of [-1, 1]) add(car, spec, side)
      geometry.instanceCount = count
      mesh.visible = count > 0
      if (count) at.needsUpdate = colour.needsUpdate = age.needsUpdate = true
    },
    clear() {
      count = owed = geometry.instanceCount = 0
      mesh.visible = false
    },
    dispose() {
      scene.remove(mesh)
      geometry.dispose()
      material.dispose()
    }
  }
}
