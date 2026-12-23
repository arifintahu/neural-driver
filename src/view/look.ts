// How each kind of road looks in each weather: light, sky, land and plants. Only values, no drawing.

import * as THREE from 'three'
import { KERB } from '../core/surface'
import type { Route, RouteType, Weather } from '../core/route'

export type PlantKind = 'pine' | 'bush' | 'rock' | 'fern' | 'mossRock' | 'tree' | 'snowPine' | 'snowRock'
export type Plants = {
  kind: PlantKind
  count: number
  /** Metres from the middle of the road, and how much further they reach on the left and on the right. */
  keepOff: number
  spread: [left: number, right: number]
  /** Share on the left side. */
  left: number
  /** Only grow in some places, with open ground in between. */
  clumps: boolean
}

export type Look = {
  sky: { zenith: number; horizon: number; clouds: number; stars: number; glow: number }
  sun: { colour: number; strength: number; direction: [number, number, number] }
  ambient: { sky: number; ground: number; strength: number }
  exposure: number
  /** `reach` multiplies the view distance of the quality level. Nothing is visible beyond `limit` metres. */
  fog: { reach: number; limit: number }
  /** `steep` is the colour of steep slopes. The verge is the strip beside the road. */
  land: { a: number; b: number; steep: number; verge: number; vergeWidth: number; vergeStrength: number; floor: number }
  road: 'coast' | 'circuit' | 'dirt' | 'snow'
  wet: boolean
  falling: 'rain' | 'snow' | null
  plants: Plants[]
  sea: boolean
  grass: boolean
  lamps: boolean
}

type Base = Omit<Look, 'wet' | 'falling' | 'lamps'>

const COAST: Base = {
  sky: { zenith: 0x1f66b8, horizon: 0xc4dcea, clouds: 0.88, stars: 0, glow: 1 },
  sun: { colour: 0xfff0d8, strength: 3.4, direction: [0.55, 0.62, -0.35] },
  ambient: { sky: 0xcfe3f2, ground: 0x6a6a4c, strength: 1.25 },
  exposure: 0.95,
  fog: { reach: 1, limit: Infinity },
  land: { a: 0x66773a, b: 0x87894f, steep: 0x9a8c78, verge: 0xa0906c, vergeWidth: 1.5, vergeStrength: 0.7, floor: 0x4c5038 },
  road: 'coast',
  plants: [
    { kind: 'pine', count: 4200, keepOff: 13, spread: [260, 0], left: 1, clumps: true },
    { kind: 'bush', count: 3200, keepOff: 7, spread: [60, 34], left: 0.55, clumps: false },
    { kind: 'rock', count: 700, keepOff: 12, spread: [60, 34], left: 0.55, clumps: false }
  ],
  sea: true, grass: true
}

const BASE: Record<RouteType, Base> = {
  coast: COAST,
  circuit: {
    ...COAST,
    sky: { ...COAST.sky, zenith: 0x2b74c4, horizon: 0xcfe0ea, clouds: 0.7 },
    land: { a: 0x55793a, b: 0x648743, steep: 0x7d8258, verge: 0xc9b996, vergeWidth: 8, vergeStrength: 1, floor: 0x55603c },
    road: 'circuit',
    plants: [
      { kind: 'tree', count: 2200, keepOff: 55, spread: [190, 190], left: 0.5, clumps: true },
      { kind: 'bush', count: 500, keepOff: 40, spread: [120, 120], left: 0.5, clumps: true }
    ],
    sea: false, grass: false
  },
  forest: {
    ...COAST,
    sky: { zenith: 0x4a86bd, horizon: 0xdfe0c8, clouds: 0.5, stars: 0, glow: 1.3 },
    sun: { colour: 0xffdca6, strength: 3.9, direction: [0.6, 0.55, -0.42] },
    ambient: { sky: 0xdbe4d2, ground: 0x6b5a3c, strength: 1.3 },
    land: { a: 0x4d5a2b, b: 0x6d6238, steep: 0x7a6a4e, verge: 0x7c6443, vergeWidth: 0.6, vergeStrength: 0.8, floor: 0x453d26 },
    road: 'dirt',
    plants: [
      { kind: 'pine', count: 10000, keepOff: 10.5, spread: [80, 80], left: 0.5, clumps: false },
      { kind: 'fern', count: 9000, keepOff: 4.8, spread: [26, 26], left: 0.5, clumps: false },
      { kind: 'mossRock', count: 900, keepOff: 11, spread: [40, 40], left: 0.5, clumps: false }
    ],
    sea: false
  },
  snow: {
    ...COAST,
    sky: { zenith: 0x3a78bd, horizon: 0xdbe6ee, clouds: 0.6, stars: 0, glow: 1 },
    sun: { colour: 0xffefd8, strength: 2.7, direction: [0.6, 0.45, -0.4] },
    ambient: { sky: 0xcfe0f4, ground: 0x9fb0c4, strength: 1 },
    exposure: 0.85,
    land: { a: 0xe4eaf0, b: 0xd3dde8, steep: 0x6f7078, verge: 0xdde5ee, vergeWidth: 1, vergeStrength: 0.8, floor: 0xaab6c2 },
    road: 'snow',
    plants: [
      { kind: 'snowPine', count: 6500, keepOff: 12, spread: [170, 170], left: 0.5, clumps: true },
      { kind: 'snowRock', count: 700, keepOff: 12, spread: [70, 70], left: 0.5, clumps: false }
    ],
    sea: false, grass: false
  }
}

export function lookOf(type: RouteType, weather: Weather): Look {
  const base = BASE[type], snow = type === 'snow'
  const look: Look = { ...base, wet: false, falling: null, lamps: false }
  if (weather === 'rain') return {
    ...look,
    sky: { zenith: snow ? 0x93a2b0 : 0x65737f, horizon: snow ? 0xbcc7d0 : 0x9aa7ae, clouds: 0, stars: 0, glow: 0 },
    sun: { ...base.sun, colour: 0xe2eaf0, strength: snow ? 0.8 : 1 },
    ambient: { ...base.ambient, sky: 0xc9d6e0, strength: snow ? 1.5 : 1.7 },
    fog: { reach: 0.7, limit: snow ? 320 : 420 },
    wet: !snow, falling: snow ? 'snow' : 'rain'
  }
  if (weather === 'fog') return {
    ...look,
    sky: { zenith: 0xa3b0b8, horizon: 0xb7c1c6, clouds: 0, stars: 0, glow: 0 },
    sun: { ...base.sun, colour: 0xf2eee4, strength: 0.9 },
    ambient: { ...base.ambient, sky: 0xd3dce2, strength: 1.7 },
    fog: { reach: 1, limit: 125 }
  }
  if (weather === 'night') return {
    ...look,
    sky: { zenith: 0x0a1733, horizon: 0x24375a, clouds: 0, stars: 1, glow: 0 },
    sun: { colour: 0xa9c1f0, strength: snow ? 0.55 : 0.9, direction: [-0.45, 0.7, 0.4] },
    ambient: { sky: 0x7f9bd0, ground: snow ? 0x5a6a88 : 0x2c3345, strength: snow ? 0.45 : 0.8 },
    exposure: 1,
    fog: { reach: 0.8, limit: Infinity },
    lamps: true
  }
  return look
}

/** The road with its kerbs, from the middle to where the shoulder begins. */
export const paved = (r: Route) => r.half + (r.lap ? KERB : 0)

/** Fog has the colour of the sky at the horizon, so that far hills fade into it. */
export function fogOf(look: Look, viewDistance: number): { colour: THREE.Color; near: number; far: number } {
  const far = Math.min(viewDistance * look.fog.reach, look.fog.limit)
  return { colour: onScreen(look.sky.horizon, look.exposure), near: far * (look.fog.limit < 200 ? 0.12 : 0.3), far }
}

/** A colour as it appears on screen. Three.js adds fog after tone mapping, so it needs the finished colour. */
function onScreen(hex: number, exposure: number): THREE.Color {
  const c = new THREE.Color(hex).multiplyScalar(exposure / 0.6)
  const film = (v: number) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081)
  const r = film(0.59719 * c.r + 0.35458 * c.g + 0.04823 * c.b)
  const g = film(0.076 * c.r + 0.90834 * c.g + 0.01566 * c.b)
  const b = film(0.0284 * c.r + 0.13383 * c.g + 0.83777 * c.b)
  const clip = (v: number) => Math.min(1, Math.max(0, v))
  return new THREE.Color(
    clip(1.60475 * r - 0.53108 * g - 0.07367 * b),
    clip(-0.10208 * r + 1.10813 * g - 0.00605 * b),
    clip(-0.00327 * r - 0.07276 * g + 1.07602 * b)
  )
}
