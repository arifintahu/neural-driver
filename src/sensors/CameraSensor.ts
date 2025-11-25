import { Sensor } from './types'
import { World } from '../sim/World'
import { Vehicle } from '../sim/Vehicle'

export class CameraSensor implements Sensor {
  width: number
  height: number
  fov: number
  downsample: number
  constructor(width = 120, height = 80, fov = Math.PI / 3, downsample = 4) {
    this.width = width
    this.height = height
    this.fov = fov
    this.downsample = downsample
  }
  read(world: World, vehicle: Vehicle): Float32Array {
    const ctx = (world as any).ctx as CanvasRenderingContext2D | undefined
    if (!ctx) return new Float32Array(0)
    const far = 120
    const nx = Math.cos(vehicle.heading)
    const ny = Math.sin(vehicle.heading)
    const cx = vehicle.x + nx * far
    const cy = vehicle.y + ny * far
    let w = this.width
    let h = this.height
    let sx = Math.max(0, Math.floor(cx - w / 2))
    let sy = Math.max(0, Math.floor(cy - h / 2))
    const maxW = (ctx.canvas as HTMLCanvasElement).width
    const maxH = (ctx.canvas as HTMLCanvasElement).height
    if (sx + w > maxW) w = Math.max(1, maxW - sx)
    if (sy + h > maxH) h = Math.max(1, maxH - sy)
    let img: ImageData
    try { img = ctx.getImageData(sx, sy, w, h) } catch { return new Float32Array(0) }
    const ds = this.downsample
    const outW = Math.max(1, Math.floor(w / ds))
    const outH = Math.max(1, Math.floor(h / ds))
    const out = new Float32Array(outW * outH)
    for (let y = 0; y < outH; y++) {
      for (let x = 0; x < outW; x++) {
        const px = x * ds
        const py = y * ds
        const idx = (py * w + px) * 4
        const r = img.data[idx]
        const g = img.data[idx + 1]
        const b = img.data[idx + 2]
        out[y * outW + x] = (r + g + b) / (255 * 3)
      }
    }
    return out
  }
  drawOverlay(ctx: CanvasRenderingContext2D, _world: World, vehicle: Vehicle) {
    const far = 120
    const nx = Math.cos(vehicle.heading)
    const ny = Math.sin(vehicle.heading)
    const cx = vehicle.x + nx * far
    const cy = vehicle.y + ny * far
    const w = this.width
    const h = this.height
    ctx.strokeStyle = 'rgba(0,200,255,0.35)'
    ctx.strokeRect(cx - w / 2, cy - h / 2, w, h)
  }
}
