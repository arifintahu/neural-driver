export class Track {
  width: number
  height: number
  centerline: Array<{ x: number; y: number }>
  inner: Array<{ x: number; y: number }>
  outer: Array<{ x: number; y: number }>
  startX: number
  startY: number
  trackWidth: number
  points: number

  constructor(width: number, height: number, opts?: { trackWidth?: number; points?: number; rxScale?: number; ryScale?: number }) {
    this.width = width
    this.height = height
    const cx = width / 2
    const cy = height / 2
    const rx = Math.min(width, height) * (opts?.rxScale ?? 0.35)
    const ry = Math.min(width, height) * (opts?.ryScale ?? 0.25)
    const points = opts?.points ?? 64
    this.centerline = []
    this.inner = []
    this.outer = []
    const tw = opts?.trackWidth ?? 120
    this.trackWidth = tw
    this.points = points
    for (let i = 0; i < points; i++) {
      const t = (i / points) * Math.PI * 2
      const x = cx + Math.cos(t) * rx
      const y = cy + Math.sin(t) * ry
      this.centerline.push({ x, y })
      const nx = Math.cos(t + Math.PI / 2)
      const ny = Math.sin(t + Math.PI / 2)
      this.inner.push({ x: x - nx * tw, y: y - ny * tw })
      this.outer.push({ x: x + nx * tw, y: y + ny * tw })
    }
    this.startX = this.centerline[0].x
    this.startY = this.centerline[0].y
  }

  draw(ctx: CanvasRenderingContext2D) {
    ctx.strokeStyle = '#555'
    ctx.lineWidth = 2
    ctx.beginPath()
    for (let i = 0; i < this.inner.length; i++) {
      const p = this.inner[i]
      if (i === 0) ctx.moveTo(p.x, p.y)
      else ctx.lineTo(p.x, p.y)
    }
    ctx.closePath()
    ctx.stroke()
    ctx.beginPath()
    for (let i = 0; i < this.outer.length; i++) {
      const p = this.outer[i]
      if (i === 0) ctx.moveTo(p.x, p.y)
      else ctx.lineTo(p.x, p.y)
    }
    ctx.closePath()
    ctx.stroke()
  }
}
