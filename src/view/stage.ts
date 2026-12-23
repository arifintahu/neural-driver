// Renderer, daylight, sky, sea and shadows. Knows nothing about roads or cars.

import * as THREE from 'three'
import { fbm, lerp } from '../core/math'
import { fogOf, type Look } from './look'
import { QUALITY, type Quality } from './quality'

export type Stage = {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer
  setQuality(q: Quality): void
  /** Changes the light, the sky and the fog. */
  setLook(l: Look): void
  resize(w: number, h: number): void
  /** Keeps sky, sea and shadows around a point. */
  follow(p: THREE.Vector3): void
  render(): void
  dispose(): void
}

const SEA_WAVE = 14
const SHADOW_REACH = 45

export function createStage(canvas: HTMLCanvasElement, quality: Quality): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.type = THREE.PCFShadowMap

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(58, 1, 0.2, 2000)
  const fog = new THREE.Fog(0xffffff, 100, 600)
  scene.fog = fog

  const { mesh: sky, uniforms } = createSky()
  let environment: THREE.WebGLRenderTarget | null = null
  scene.add(sky)

  const sun = new THREE.DirectionalLight(), hemisphere = new THREE.HemisphereLight()
  Object.assign(sun.shadow.camera, {
    left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH, near: 1, far: 300
  })
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.04
  scene.add(sun, sun.target, hemisphere)

  const waves = waveTexture()
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x1b5673, roughness: 0.28, metalness: 0.1, normalMap: waves })
  )
  scene.add(sea)

  let look: Look | null = null, viewDistance = QUALITY[quality].viewDistance
  const towardsSun = uniforms.sun.value
  const setFog = () => {
    if (!look) return
    const { colour, near, far } = fogOf(look, viewDistance)
    fog.color.copy(colour)
    fog.near = near
    fog.far = far
  }

  const stage: Stage = {
    scene, camera, renderer,
    setQuality(q) {
      const { pixelRatio, shadowSize } = QUALITY[q]
      viewDistance = QUALITY[q].viewDistance
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, pixelRatio))
      renderer.shadowMap.enabled = sun.castShadow = shadowSize > 0
      if (shadowSize && sun.shadow.mapSize.x !== shadowSize) {
        sun.shadow.mapSize.set(shadowSize, shadowSize)
        sun.shadow.map?.dispose()
        sun.shadow.map = null
      }
      setFog()
      sky.scale.setScalar(viewDistance * 1.5)
      sea.scale.setScalar(viewDistance * 2.6)
      waves.repeat.setScalar(viewDistance * 2.6 / SEA_WAVE)
      camera.far = viewDistance * 2
      camera.updateProjectionMatrix()
    },
    setLook(next) {
      look = next
      renderer.toneMappingExposure = look.exposure
      uniforms.zenith.value.set(look.sky.zenith)
      uniforms.horizon.value.set(look.sky.horizon)
      uniforms.clouds.value = look.sky.clouds
      uniforms.stars.value = look.sky.stars
      uniforms.glow.value = look.sky.glow
      towardsSun.set(...look.sun.direction).normalize()
      sun.color.set(look.sun.colour)
      sun.intensity = look.sun.strength
      hemisphere.color.set(look.ambient.sky)
      hemisphere.groundColor.set(look.ambient.ground)
      hemisphere.intensity = look.ambient.strength
      sea.visible = look.sea
      setFog()
      environment?.dispose()
      environment = bakeEnvironment(renderer, sky, look.land.floor)
      scene.environment = environment.texture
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
      sun.position.copy(sun.target.position).addScaledVector(towardsSun, 150)
    },
    render() { renderer.render(scene, camera) },
    dispose() {
      disposeTree(scene)
      sun.dispose()
      waves.dispose()
      environment?.dispose()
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

function createSky() {
  const uniforms = {
    zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 1, 0) },
    clouds: { value: 0 }, stars: { value: 0 }, glow: { value: 1 }
  }
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms,
    vertexShader: `varying vec3 dir;
      void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 dir; uniform vec3 zenith, horizon, sun; uniform float clouds, stars, glow;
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
        col += vec3(1.0, 0.85, 0.6) * (pow(s, 8.0) * 0.15 + pow(s, 900.0) * 8.0) * smoothstep(0.0, 0.1, y) * glow;
        if (stars > 0.0) {
          // One star in some of the cells of a grid, and a moon where the light comes from.
          vec2 grid = d.xz / (y + 0.35) * 70.0, cell = floor(grid);
          float lit = step(0.965, hash(cell)) * smoothstep(0.35, 0.0, length(fract(grid) - 0.5));
          col += vec3(0.8, 0.88, 1.0) * lit * hash(cell + 7.0) * smoothstep(0.03, 0.25, y);
          col += vec3(0.95, 0.97, 1.0) * smoothstep(0.9993, 0.9996, s) * 1.6;
          col += vec3(0.5, 0.62, 0.9) * pow(s, 60.0) * 0.12;
        }
        vec2 q = d.xz / (y + 0.16) * 1.5;
        float cloud = smoothstep(0.5, 0.74, layers(q + 3.0)) * smoothstep(0.02, 0.2, y);
        float shade = smoothstep(0.45, 0.85, layers(q + sun.xz * 0.18 + 3.0));
        gl_FragColor = vec4(mix(col, mix(vec3(1.05), vec3(0.66, 0.72, 0.8), shade), cloud * clouds), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), material)
  sky.frustumCulled = false
  sky.renderOrder = -1
  return { mesh: sky, uniforms }
}

function bakeEnvironment(renderer: THREE.WebGLRenderer, sky: THREE.Mesh, floorColour: number): THREE.WebGLRenderTarget {
  const baker = new THREE.PMREMGenerator(renderer), scene = new THREE.Scene()
  const copy = sky.clone()
  copy.scale.setScalar(100)
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(90, 24).rotateX(-Math.PI / 2).translate(0, -2, 0),
    new THREE.MeshBasicMaterial({ color: floorColour })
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
