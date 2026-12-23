// What moves or shines because of the weather: rain, snowfall and the car's lights on the road.

import * as THREE from 'three'
import type { Look } from './look'

export type WeatherView = {
  /** Keeps the weather around the camera and the lights on the car. */
  update(car: THREE.Object3D, camera: THREE.Vector3, dt: number): void
  dispose(): void
}

/** Drops fill a box of this size around the camera. */
const BOX = new THREE.Vector3(36, 18, 36)
const KINDS = {
  rain: { count: 2600, speed: 24, drift: 2, long: 0.75, wide: 0.012, colour: 0xc9d8e4, opacity: 0.42 },
  snow: { count: 3000, speed: 2.6, drift: 1.2, long: 0.045, wide: 0.045, colour: 0xffffff, opacity: 0.9 }
}
const HEADLIGHT_REACH = 110

export function createWeather(scene: THREE.Scene, look: Look, reducedMotion: boolean): WeatherView {
  const drops = look.falling && createDrops(look.falling, reducedMotion)
  if (drops) scene.add(drops.mesh)
  const lights = look.lamps ? createHeadlights(look.road === 'snow' ? 700 : 2600) : null
  if (lights) scene.add(lights, lights.target)
  const ahead = new THREE.Vector3()

  return {
    update(car, camera, dt) {
      drops?.update(camera, dt)
      if (!lights) return
      car.updateMatrixWorld()
      lights.visible = car.visible
      lights.position.copy(ahead.set(0, 0.95, 1.4)).applyMatrix4(car.matrixWorld)
      lights.target.position.copy(ahead.set(0, -0.2, 40)).applyMatrix4(car.matrixWorld)
    },
    dispose() {
      if (drops) {
        scene.remove(drops.mesh)
        drops.mesh.geometry.dispose()
        drops.mesh.material.dispose()
      }
      if (lights) {
        scene.remove(lights, lights.target)
        lights.dispose()
      }
    }
  }
}

/** One wide light for both lamps, without shadows. */
function createHeadlights(strength: number): THREE.SpotLight {
  return new THREE.SpotLight(0xfff1d6, strength, HEADLIGHT_REACH, 0.42, 0.8, 1.5)
}

/** The drops never move themselves. The shader wraps them around the camera, so no memory is written. */
function createDrops(kind: 'rain' | 'snow', reducedMotion: boolean) {
  const { count, speed, drift, long, wide, colour, opacity } = KINDS[kind]
  const total = reducedMotion ? count / 4 : count
  const quad = new THREE.PlaneGeometry(1, 1), geometry = new THREE.InstancedBufferGeometry()
  geometry.index = quad.index
  geometry.setAttribute('position', quad.attributes.position)
  const seeds = new Float32Array(total * 3)
  // Evenly spread without random numbers, so that it always looks the same.
  for (let i = 0; i < total; i++) seeds.set([i * 0.7548777 % 1, i * 0.5698403 % 1, i * 0.4301597 % 1], i * 3)
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 3))
  geometry.instanceCount = total

  const uniforms = {
    around: { value: new THREE.Vector3() }, time: { value: 0 }, box: { value: BOX },
    // Without streaks a drop is a dot.
    size: { value: new THREE.Vector2(reducedMotion && kind === 'rain' ? 0.03 : wide, reducedMotion ? 0.05 : long) },
    fall: { value: new THREE.Vector2(drift, speed) }, colour: { value: new THREE.Color(colour) }, opacity: { value: opacity }
  }
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 seed; uniform vec3 around, box; uniform vec2 size, fall; uniform float time;
      varying vec2 at; varying float fade;
      void main() {
        vec3 p = seed * box;
        p.y -= time * fall.y * (0.85 + seed.x * 0.3);
        p.x += time * fall.x + sin(time * 1.3 + seed.z * 40.0) * 0.25;
        p = mod(p - around + box * 0.5, box) - box * 0.5 + around;
        vec3 away = p - cameraPosition;
        // Turned towards the camera around the upright axis.
        vec3 side = normalize(cross(away, vec3(0.0, 1.0, 0.0)));
        vec3 up = normalize(vec3(-fall.x, fall.y, 0.0));
        p += side * position.x * size.x + up * position.y * size.y;
        at = position.xy * 2.0;
        fade = smoothstep(18.0, 9.0, length(away)) * smoothstep(1.0, 2.5, length(away));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform vec3 colour; uniform float opacity; varying vec2 at; varying float fade;
      void main() {
        float a = (1.0 - smoothstep(0.4, 1.0, length(at))) * fade * opacity;
        if (a < 0.01) discard;
        gl_FragColor = vec4(colour, a);
        #include <colorspace_fragment>
      }`
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  return {
    mesh,
    update(camera: THREE.Vector3, dt: number) {
      uniforms.around.value.copy(camera)
      // Repeats after a while, before the numbers get too large for the graphics card.
      uniforms.time.value = (uniforms.time.value + dt) % 600
    }
  }
}
