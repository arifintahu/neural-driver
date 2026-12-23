// Renderer, daylight, sky, sea and shadows. Knows nothing about roads or cars.

import * as THREE from 'three'
import { fbm, lerp } from '../core/math'
import { QUALITY, type Quality } from './quality'

export type Stage = {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer
  setQuality(q: Quality): void
  resize(w: number, h: number): void
  /** Keeps sky, sea and shadows around a point. */
  follow(p: THREE.Vector3): void
  render(): void
  dispose(): void
}

const HORIZON = 0xc4dcea
/** HORIZON as it appears on screen. Three.js adds fog after tone mapping, so it needs the finished colour. */
const FOG = 0xcad4d9
const ZENITH = 0x1f66b8
const SUN = new THREE.Vector3(0.55, 0.62, -0.35).normalize()
const SEA_WAVE = 14
const SHADOW_REACH = 45

export function createStage(canvas: HTMLCanvasElement, quality: Quality): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.95
  renderer.shadowMap.type = THREE.PCFShadowMap

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(58, 1, 0.2, 2000)
  const fog = new THREE.Fog(FOG, 100, 600)
  scene.fog = fog

  const sky = createSky()
  const environment = bakeEnvironment(renderer, sky)
  scene.environment = environment.texture
  scene.add(sky)

  const sun = new THREE.DirectionalLight(0xfff0d8, 3.4)
  Object.assign(sun.shadow.camera, {
    left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH, near: 1, far: 300
  })
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.04
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xcfe3f2, 0x6a6a4c, 1.25))

  const waves = waveTexture()
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x1b5673, roughness: 0.28, metalness: 0.1, normalMap: waves })
  )
  scene.add(sea)

  const stage: Stage = {
    scene, camera, renderer,
    setQuality(q) {
      const { pixelRatio, shadowSize, viewDistance } = QUALITY[q]
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, pixelRatio))
      renderer.shadowMap.enabled = sun.castShadow = shadowSize > 0
      if (shadowSize && sun.shadow.mapSize.x !== shadowSize) {
        sun.shadow.mapSize.set(shadowSize, shadowSize)
        sun.shadow.map?.dispose()
        sun.shadow.map = null
      }
      fog.near = viewDistance * 0.3
      fog.far = viewDistance
      sky.scale.setScalar(viewDistance * 1.5)
      sea.scale.setScalar(viewDistance * 2.6)
      waves.repeat.setScalar(viewDistance * 2.6 / SEA_WAVE)
      camera.far = viewDistance * 2
      camera.updateProjectionMatrix()
    },
    resize(w, h) {
      renderer.setSize(w, h, false)
      camera.aspect = w / Math.max(1, h)
      camera.updateProjectionMatrix()
    },
    follow(p) {
      sky.position.set(p.x, 0, p.z)
      sea.position.set(p.x, 0, p.z)
      waves.offset.set((p.x / SEA_WAVE) % 1, (-p.z / SEA_WAVE) % 1)
      // Move the shadow in steps, or its edges shimmer while driving.
      const step = 1
      sun.target.position.set(Math.round(p.x / step) * step, Math.round(p.y / step) * step, Math.round(p.z / step) * step)
      sun.position.copy(sun.target.position).addScaledVector(SUN, 150)
    },
    render() { renderer.render(scene, camera) },
    dispose() {
      disposeTree(scene)
      sun.dispose()
      waves.dispose()
      environment.dispose()
      renderer.dispose()
    }
  }
  stage.setQuality(quality)
  return stage
}

/** Frees the GPU memory of everything under `root`. */
export function disposeTree(root: THREE.Object3D): void {
  root.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return
    o.geometry.dispose()
    for (const m of [o.material].flat()) {
      m.map?.dispose()
      m.dispose()
    }
    if (o instanceof THREE.InstancedMesh) o.dispose()
  })
}

function createSky(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      zenith: { value: new THREE.Color(ZENITH) },
      horizon: { value: new THREE.Color(HORIZON) },
      sun: { value: SUN }
    },
    vertexShader: `varying vec3 dir;
      void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 dir; uniform vec3 zenith, horizon, sun;
      float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 q) {
        vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float layers(vec2 q) {
        float a = 0.5, r = 0.0;
        for (int i = 0; i < 5; i++) { r += a * noise(q); q = q * 2.03 + 11.0; a *= 0.5; }
        return r;
      }
      void main() {
        vec3 d = normalize(dir); float y = max(d.y, 0.0);
        // The lowest sky has the fog's colour, so far hills fade into it.
        vec3 col = mix(horizon, zenith, pow(max(y - 0.07, 0.0), 0.6));
        float s = max(dot(d, sun), 0.0);
        col += vec3(1.0, 0.85, 0.6) * (pow(s, 8.0) * 0.15 + pow(s, 900.0) * 8.0) * smoothstep(0.0, 0.1, y);
        vec2 q = d.xz / (y + 0.16) * 1.5;
        float cloud = smoothstep(0.5, 0.74, layers(q + 3.0)) * smoothstep(0.02, 0.2, y);
        float shade = smoothstep(0.45, 0.85, layers(q + sun.xz * 0.18 + 3.0));
        gl_FragColor = vec4(mix(col, mix(vec3(1.05), vec3(0.66, 0.72, 0.8), shade), cloud * 0.88), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), material)
  sky.frustumCulled = false
  sky.renderOrder = -1
  return sky
}

function bakeEnvironment(renderer: THREE.WebGLRenderer, sky: THREE.Mesh): THREE.WebGLRenderTarget {
  const baker = new THREE.PMREMGenerator(renderer), scene = new THREE.Scene()
  const copy = sky.clone()
  copy.scale.setScalar(100)
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(90, 24).rotateX(-Math.PI / 2).translate(0, -2, 0),
    new THREE.MeshBasicMaterial({ color: 0x4c5038 })
  )
  scene.add(copy, floor)
  const target = baker.fromScene(scene, 0, 0.1, 200)
  baker.dispose()
  floor.geometry.dispose()
  floor.material.dispose()
  return target
}

/** A repeating normal map of small waves. */
function waveTexture(): THREE.DataTexture {
  const size = 128, data = new Uint8Array(size * size * 4)
  const raw = (x: number, y: number) => fbm(x * 9 / size, y * 22 / size, 3)
  // Fading into a copy one texture earlier makes the pattern repeat without a seam.
  const row = (x: number, y: number) => lerp(raw(x, y), raw(x - size, y), x / size)
  const height = (x: number, y: number) => lerp(row(x, y), row(x, y - size), y / size)
  const n = new THREE.Vector3()
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    n.set(height(x, y) - height(x + 1, y), height(x, y) - height(x, y + 1), 0.22).normalize()
    data.set([n.x * 127 + 128, n.y * 127 + 128, n.z * 127 + 128, 255], (y * size + x) * 4)
  }
  const texture = new THREE.DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}
