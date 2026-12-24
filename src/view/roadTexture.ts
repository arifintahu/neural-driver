// The pictures on the road: tarmac with lines, kerbs, dirt with wheel tracks, and packed snow.

import * as THREE from 'three'
import { rng } from '../core/math'
import type { Look } from './look'

type Brush = {
  g: CanvasRenderingContext2D
  /** Height of the picture, which is ten metres of road. */
  h: number
  grain: () => number
  /** From metres right of the middle to pixels. */
  x(offset: number): number
  width(metres: number): number
}

/** Ten metres of road, `total` metres wide with its shoulders. */
export function roadTexture(road: Look['road'], total: number, verge: number): THREE.CanvasTexture {
  const w = 512, h = 512, canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d')!
  const brush: Brush = {
    g, h, grain: rng(1),
    x: offset => (offset / total + 0.5) * w,
    width: metres => metres / total * w
  }
  if (road !== 'coast') {
    g.fillStyle = `#${new THREE.Color(verge).getHexString()}`
    g.fillRect(0, 0, w, h)
  }
  PAINT[road](brush)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

const PAINT: Record<Look['road'], (b: Brush) => void> = {
  coast(b) {
    const { g, x, width, h } = b
    g.fillStyle = '#9a8c6c'
    g.fillRect(0, 0, width(11.6), h)
    g.fillStyle = '#55575a'
    g.fillRect(x(-4.2), 0, width(8.4), h)
    for (const track of [-2.8, -1.2, 1.2, 2.8]) stripe(b, track, 1.2, '40,42,46', 0.3)
    speckle(b, 26000, 40, 130, 0.16)
    g.fillStyle = '#e9e9e4'
    for (const edge of [-3.75, 3.75]) g.fillRect(x(edge - 0.08), 0, width(0.16), h)
    g.fillRect(x(-0.07), 0, width(0.14), h * 0.4)
  },
  circuit(b) {
    const { g, x, width, h } = b
    g.fillStyle = '#3f4144'
    g.fillRect(x(-6), 0, width(12), h)
    // The line that most cars take is darker with rubber.
    for (const track of [-1.6, 0.2, 1.8]) stripe(b, track, 1.8, '18,19,22', 0.32)
    speckle(b, 26000, 30, 140, 0.14)
    for (const side of [-1, 1]) for (let k = 0; k < 6; k++) {
      g.fillStyle = k % 2 ? '#f1efe8' : '#c8281c'
      g.fillRect(x(side > 0 ? 5 : -6), k * h / 6, width(1), h / 6 + 1)
    }
    g.fillStyle = '#f2f2ee'
    for (const edge of [-4.92, 4.92]) g.fillRect(x(edge - 0.1), 0, width(0.2), h)
  },
  dirt(b) {
    const { g, x, width, h, grain } = b
    g.fillStyle = '#8a6a45'
    g.fillRect(x(-3.4), 0, width(6.8), h)
    // Ragged edges, and grass that survives between the wheels.
    for (let k = 0; k < 900; k++) {
      const side = grain() < 0.5 ? -1 : 1, size = 2 + grain() * 9
      g.fillStyle = grain() < 0.5 ? '#8a6a45' : '#7c6443'
      g.fillRect(x(side * (3.1 + grain() * 0.9)), grain() * h, size, size * 1.6)
    }
    for (const track of [-2.3, -0.4, 0.4, 2.3]) stripe(b, track, 0.8, '150,118,78', 0.35)
    for (const track of [-1.35, 1.35]) stripe(b, track, 1.5, '66,46,28', 0.75)
    for (let k = 0; k < 1500; k++) {
      g.fillStyle = `rgba(${78 + grain() * 30},${88 + grain() * 26},44,.5)`
      g.fillRect(x((grain() + grain() - 1) * 0.55), grain() * h, 2, 3 + grain() * 5)
    }
    speckle(b, 22000, 40, 190, 0.17)
  },
  snow(b) {
    const { g, x, width, h, grain } = b
    g.fillStyle = '#c9d3dd'
    g.fillRect(x(-3.9), 0, width(7.8), h)
    for (const track of [-2.75, -1.1, 1.1, 2.75]) stripe(b, track, 0.95, '104,118,134', 0.62)
    // Tyre marks across the ruts.
    for (let k = 0; k < 420; k++) {
      const track = [-2.75, -1.1, 1.1, 2.75][k % 4]
      g.fillStyle = `rgba(80,94,110,${0.1 + grain() * 0.18})`
      g.fillRect(x(track - 0.3 + grain() * 0.3), grain() * h, width(0.3), 2)
    }
    speckle(b, 16000, 150, 105, 0.22)
  }
}

/** A soft line along the road. */
function stripe({ g, x, width, h }: Brush, middle: number, wide: number, rgb: string, strength: number) {
  const shade = g.createLinearGradient(x(middle - wide / 2), 0, x(middle + wide / 2), 0)
  shade.addColorStop(0, `rgba(${rgb},0)`)
  shade.addColorStop(0.5, `rgba(${rgb},${strength})`)
  shade.addColorStop(1, `rgba(${rgb},0)`)
  g.fillStyle = shade
  g.fillRect(x(middle - wide / 2), 0, width(wide), h)
}

function speckle({ g, h, grain }: Brush, count: number, dark: number, range: number, strength: number) {
  const w = g.canvas?.width ?? h
  for (let k = 0; k < count; k++) {
    const v = dark + grain() * range
    g.fillStyle = `rgba(${v},${v},${v},${strength})`
    g.fillRect(grain() * w, grain() * h, 1 + grain(), 1 + grain() * 1.5)
  }
}
