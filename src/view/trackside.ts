// What stands beside a circuit (tyre walls, grandstand, pit wall) and the marker poles of the snow pass.

import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rng, wrapPi } from '../core/math'
import { drawnStations, pointAt, type Route } from '../core/route'
import type { Ground } from '../core/terrain'
import { box, coloured, instances, type Spot } from './shapes'

const POLE_EVERY = 25
/** Tyre walls stand on the outside of bends tighter than this. */
const BEND = 1 / 150
const STACK = 1.05
const SECTION = 8
const STAND_SECTIONS = 9

/** Thin poles, so the car goes through them without a crash. */
export function markerPoles(route: Route, ground: Ground, solid: THREE.Material, shining: THREE.Material | null): THREE.Object3D[] {
  const spots: Spot[] = []
  for (let s = 5; s < route.length; s += POLE_EVERY) for (const side of [-1, 1]) {
    const p = pointAt(route, s, side * (route.half + 0.9))
    spots.push({ ...p, y: ground.height(p.x, p.z) })
  }
  const pole = mergeGeometries([box(0.09, 1.5, 0.09, 0, 0.75, 0, 0xf0621c), box(0.1, 0.22, 0.1, 0, 1.3, 0, 0xf6f4ee), box(0.1, 0.12, 0.1, 0, 1.5, 0, 0x1a1c1f)])
  const poles = [instances(pole, solid, spots)]
  if (shining) poles.push(instances(box(0.11, 0.24, 0.11, 0, 1.3, 0, 0xe6ecf2), shining, spots))
  return poles
}

/** Where stacks of tyres stand: `half` + 9 m from the middle, on the outside of bends. */
export function tyreWallSpots(route: Route, ground: Ground): Spot[] {
  const away = route.half + 9, last = drawnStations(route) - 1, spots: Spot[] = []
  /** Metres along the road to the next stack. */
  let next = 0
  for (let i = 8; i < last - 8; i++) {
    const turn = wrapPi(route.heading[i + 8] - route.heading[i - 8]) / (16 * route.ds)
    if (Math.abs(turn) < BEND) {
      next = 0
      continue
    }
    // Heading grows towards the left, so the outside of a left bend is on the right.
    const side = Math.sign(turn)
    // The outside of a bend is longer than the road.
    const every = STACK / (1 + Math.abs(turn) * away)
    for (; next < route.ds; next += every) {
      const p = pointAt(route, i * route.ds + next, side * away), near = ground.near(p.x, p.z)
      // Not on another part of the track.
      if (near && Math.abs(near.offset) >= away - 0.6) spots.push({ ...p, y: ground.height(p.x, p.z) })
    }
    next -= route.ds
  }
  return spots
}

export function trackside(route: Route, ground: Ground, solid: THREE.Material): THREE.Object3D[] {
  const walls = tyreWallSpots(route, ground)
  const stacks = [0xc8281c, 0xf1efe8].map((stripe, k) =>
    instances(tyres(stripe), solid, walls.filter((_, i) => Math.floor(i / 3) % 2 === k)))

  const near = (from: number, to: number, step: number, offset: number): Spot[] => {
    const spots: Spot[] = []
    for (let s = from; s < to; s += step) {
      const p = pointAt(route, (route.startS + s + route.lap!) % route.lap!, offset), place = ground.near(p.x, p.z)
      if (place && Math.abs(place.offset) > Math.abs(offset) - 1) spots.push(p)
    }
    return spots
  }
  const seats = near(-16, STAND_SECTIONS * SECTION - 16, SECTION, -(route.half + 10))
  const stand = [0, 1].map(k => instances(grandstand(k + 1), solid, seats.filter((_, i) => i % 2 === k)))
  const pit = instances(pitWall(), solid, near(-24, 60, 4, route.half + 8))
  const garages = instances(garage(), solid, near(-16, 56, 7, route.half + 17))
  return [...stacks, ...stand, pit, garages]
}

function tyres(stripe: number): THREE.BufferGeometry {
  return mergeGeometries([0, 1, 2, 3].map(k =>
    coloured(new THREE.CylinderGeometry(0.5, 0.5, 0.27, 9).translate(0, 0.15 + k * 0.29, 0), k === 2 ? stripe : 0x202226)))
}

/** One section, full of people. The road is on the side of -x, because the stand is on the left. */
function grandstand(seed: number): THREE.BufferGeometry {
  const r = rng(seed * 31), parts: THREE.BufferGeometry[] = [], shirts = [0xd8321c, 0xffc72c, 0x0a5bd3, 0xf2f0ea, 0x2f7d4f, 0x33363b]
  const skins = [0x8d5a3c, 0xc98f6b, 0xe6b894, 0x5c3a28]
  for (let row = 0; row < 7; row++) {
    const x = row * 0.95, floor = 1.3 + row * 0.55
    parts.push(box(0.95, floor, SECTION, x, floor / 2, 0, row % 2 ? 0xaeb4b8 : 0xbdc2c5))
    for (let k = 0; k < 11; k++) {
      if (r() < 0.12) continue
      const z = -SECTION / 2 + 0.5 + k * 0.7 + r() * 0.15, tall = 0.62 + r() * 0.35
      parts.push(
        box(0.3, tall, 0.42, x + 0.1, floor + tall / 2, z, shirts[Math.floor(r() * shirts.length)]),
        box(0.22, 0.24, 0.22, x + 0.08, floor + tall + 0.13, z, skins[Math.floor(r() * skins.length)]))
    }
  }
  parts.push(box(0.12, 0.7, SECTION, -0.55, 1.65, 0, 0x14202b), box(8.4, 0.18, SECTION, 3, 8.2, 0, 0xf2f2ee))
  for (const z of [-SECTION / 2 + 0.1, SECTION / 2 - 0.1]) parts.push(box(0.22, 8.2, 0.22, 6.5, 4.1, z, 0x6a7278))
  return mergeGeometries(parts)
}

const pitWall = () => mergeGeometries([
  box(0.3, 1, 4.05, 0, 0.5, 0, 0xe9e9e4), box(0.32, 0.22, 4.05, 0, 0.72, 0, 0x14202b), box(0.05, 1.1, 4.05, 0, 1.55, 0, 0x8d979d)
])

const garage = () => mergeGeometries([
  box(6, 4, 7.05, 0, 2, 0, 0xdfe2e3), box(0.2, 2.9, 5.6, 3, 1.45, 0, 0x23282d), box(6.8, 0.35, 7.05, 0.4, 4.2, 0, 0x14202b)
])
