import * as THREE from 'three'
import { expect, it, vi } from 'vitest'
import { buildRoute, pointAt } from '../../src/core/route'
import { createGround } from '../../src/core/terrain'
import { lookOf } from '../../src/view/look'
import { createGroundView, TILE, tileGeometry } from '../../src/view/ground'

const route = buildRoute({ type: 'coast', seed: 3, weather: 'clear', obstacles: 'none' })
const ground = createGround(route)
const tx = Math.floor(route.x[500] / TILE), tz = Math.floor(route.z[500] / TILE)
const at = (g: { positions: Float32Array }, k: number) => Array.from(g.positions.subarray(k * 3, k * 3 + 3))

it('meets the next tile exactly', () => {
  const n = TILE / 2.5, a = tileGeometry(ground, tx, tz, 2.5), b = tileGeometry(ground, tx + 1, tz, 2.5)
  for (let row = 0; row <= n; row++) expect(at(a, row * (n + 1) + n)).toEqual(at(b, row * (n + 1)))
})

it('hides gaps between detailed and simple tiles with a skirt', () => {
  const n = TILE / 10, g = tileGeometry(ground, tx, tz, 10), grid = (n + 1) ** 2
  expect(g.positions.length / 3).toBe(grid + 4 * (n + 1))
  // The first skirt edge runs along the first row, 2 m lower.
  for (let k = 0; k <= n; k++) {
    const top = at(g, k), low = at(g, grid + k)
    expect([low[0], low[2]]).toEqual([top[0], top[2]])
    expect(top[1] - low[1]).toBeCloseTo(2, 3)
  }
})

it('stays below the road surface, so the road never flickers', () => {
  const g = tileGeometry(ground, tx, tz, 2.5)
  for (let k = 0; k < (TILE / 2.5 + 1) ** 2; k++) {
    const [x, y, z] = at(g, k), place = ground.near(x, z)!
    if (Math.abs(place.offset) < 4) expect(y).toBeLessThan(place.y - 0.1)
  }
})

it('has all the ground again as soon as the car jumps back to the start', () => {
  const pen = new Proxy({}, { get: (_, k) => k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true })
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) })
  const scene = new THREE.Scene(), view = createGroundView(scene, route, ground, lookOf('coast', 'clear'))
  const tiles = () => scene.children[0].children.filter(c => (c as THREE.Mesh).geometry.getAttribute('color')).length
  const goTo = (s: number) => {
    const p = pointAt(route, s, -2)
    view.update(new THREE.Vector3(p.x, p.y, p.z), 600)
  }
  goTo(route.startS)
  const complete = tiles()
  for (let s = route.startS; s < route.startS + 2500; s += 2) goTo(s)
  goTo(route.startS)
  expect(tiles()).toBeGreaterThanOrEqual(complete)
  view.dispose()
  vi.unstubAllGlobals()
}, 30000)
