import * as THREE from 'three'
import { beforeEach, expect, it, vi } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { createDrive, type Drive } from '../../src/core/drive'
import { locate, pointAt, type RouteSpec } from '../../src/core/route'
import { DEFAULT_SENSORS, lidarRange, readInputs } from '../../src/core/sensors'
import { createSensorView } from '../../src/view/sensorView'

const ALL = { ...DEFAULT_SENSORS, close: true }
let scene: THREE.Scene, view: ReturnType<typeof createSensorView>
beforeEach(() => {
  const pen = new Proxy({}, { get: () => () => {}, set: () => true })
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) })
  scene = new THREE.Scene()
  view = createSensorView(scene)
})

const drive = (over: Partial<RouteSpec> = {}) =>
  createDrive({ type: 'coast', seed: 3, weather: 'clear', obstacles: 'none', ...over }, CROSSOVER, true)
function putAt(d: Drive, s: number, offset = -2) {
  Object.assign(d.car, pointAt(d.route, s, offset), { h: pointAt(d.route, s, offset).heading })
  d.place = locate(d.route, d.car.x, d.car.z, -1)
}
const part = (name: string) => scene.getObjectByName(name) as THREE.Mesh
/** The corners of what is drawn on the ground, or the points. */
function corners(name: string): THREE.Vector3[] {
  const { geometry: g } = part(name), p = g.attributes.position
  return Array.from({ length: g.drawRange.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, g.index ? g.index.getX(i) : i))
}
const away = (d: Drive, p: THREE.Vector3) => Math.hypot(p.x - d.car.x, p.z - d.car.z)

it('distances ends where the inputs say', () => {
  const d = drive()
  putAt(d, 300)
  view.show('distances', d, ALL)
  const wanted = Math.max(...[...readInputs(d).subarray(0, 16)].map(v => v * 35))
  expect(Math.max(...corners('lines').map(p => away(d, p)))).toBeCloseTo(wanted, 0)
})

it('no lidar point beyond 10 m in fog, and orange points only on obstacles', () => {
  const d = drive({ weather: 'fog', obstacles: 'traffic' }), slow = d.traffic[0]
  putAt(d, slow.s - 6, slow.lane)
  slow.parts.forEach((p, k) => Object.assign(p, pointAt(d.route, slow.s + [-1.4, 0, 1.4][k], slow.lane), { s: slow.s }))
  view.show('lidar', d, ALL)
  const points = corners('points'), colour = part('points').geometry.attributes.color
  expect(points.length).toBeGreaterThan(30)
  expect(Math.max(...points.map(p => away(d, p)))).toBeLessThanOrEqual(lidarRange('fog') + 0.01)
  const orange = points.filter((_, i) => colour.getX(i) > 0.9 && colour.getZ(i) < 0.1)
  expect(orange.length).toBeGreaterThan(5)
  for (const p of orange) expect(Math.hypot(p.x - slow.x, p.z - slow.z)).toBeLessThan(2.6)
})

it('the camera sees half as far in fog', () => {
  const furthest = (weather: 'clear' | 'fog') => {
    const d = drive({ weather })
    putAt(d, 300)
    view.show('camera', d, ALL)
    return Math.max(...corners('lines').map(p => away(d, p)))
  }
  expect(furthest('clear')).toBeGreaterThan(44)
  expect(furthest('clear')).toBeLessThan(53)
  expect(furthest('fog')).toBeLessThan(28)
})

it('the camera shows only the road, because that is all the AI gets from it', () => {
  const drawn = (obstacles: 'none' | 'lots') => {
    const d = drive({ obstacles })
    putAt(d, 300)
    view.show('camera', d, ALL)
    return corners('lines')
  }
  expect(drawn('lots')).toEqual(drawn('none'))
})

it('radar marks nothing for cones, and the nearest slow car', () => {
  const cones = drive({ obstacles: 'lots' })
  putAt(cones, cones.obstacles.groups[0].fromS - 20, 2)
  view.show('radar', cones, ALL)
  expect(part('marker').visible).toBe(false)
  const d = drive({ obstacles: 'traffic' }), slow = d.traffic[0]
  putAt(d, slow.s - 30, slow.lane)
  view.show('radar', d, ALL)
  expect(part('marker').visible).toBe(true)
  expect(part('marker').position.x).toBeCloseTo(slow.x, 3)
})

it('close range reaches 5 m from the body', () => {
  const d = drive()
  putAt(d, 300, 0)
  view.show('close', d, ALL)
  const reach = corners('lines').map(p => away(d, p))
  expect(Math.max(...reach)).toBeLessThan(5 + Math.hypot(CROSSOVER.length, CROSSOVER.width) / 2)
  expect(Math.min(...reach)).toBeGreaterThan(CROSSOVER.width / 2 - 0.1)
})

const seen = () => scene.children.some(o => o.visible)
it('a sensor that is off, road only and dispose leave nothing in the scene', () => {
  const d = drive()
  view.show('lidar', d, ALL)
  expect(seen()).toBe(true)
  view.show('lidar', d, { ...ALL, lidar: false })
  expect(seen()).toBe(false)
  view.show('distances', d, { ...ALL, lidar: false })
  expect(seen()).toBe(false)
  view.show('road', d, ALL)
  expect(seen()).toBe(false)
  view.dispose()
  expect(scene.children).toEqual([])
})

it('keeps its buffers', () => {
  const d = drive({ obstacles: 'traffic' })
  const before = part('lines').geometry.attributes.position
  for (const id of ['distances', 'lidar', 'camera', 'radar', 'close', 'reach'] as const) {
    view.show(id, d, ALL)
    for (const p of [...corners('lines'), ...corners('points')]) expect(Number.isFinite(p.x + p.y + p.z)).toBe(true)
  }
  expect(part('lines').geometry.attributes.position).toBe(before)
})

it('the reach of the sensors is drawn for those that are on', () => {
  const d = drive(), furthest = (on: typeof ALL) => {
    view.show('reach', d, on)
    return Math.max(0, ...corners('lines').map(p => away(d, p)))
  }
  expect(furthest(ALL)).toBeCloseTo(70, 0)
  expect(furthest({ ...ALL, radar: false })).toBeCloseTo(50, 0)
  expect(furthest({ ...ALL, radar: false, camera: false })).toBeCloseTo(35, 0)
  view.show('reach', d, { lidar: false, camera: false, radar: false, close: false })
  expect(corners('lines')).toEqual([])
})
