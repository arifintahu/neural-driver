// Canvas renderers for the Neural Driver panels. All of them are pure reads of the engine.

import { Engine } from './engine'
import { Pt } from './track'

export type Overlays = {
  beams: number; fov: number; range: number
  ultraRange: number; ultraWidth: number; camW: number; camH: number
  showLidar: boolean; showUltra: boolean; showCam: boolean; showTrails: boolean
}

type Fitted = { ctx: CanvasRenderingContext2D; w: number; h: number }

/** Size the backing store to the element's CSS box at device resolution, then clear it. */
function fit(c: HTMLCanvasElement): Fitted | null {
  const r = c.getBoundingClientRect()
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const w = Math.round(r.width), h = Math.round(r.height)
  if (!w || !h) return null
  if (c.width !== w * dpr || c.height !== h * dpr) { c.width = w * dpr; c.height = h * dpr }
  const ctx = c.getContext('2d')
  if (!ctx) return null
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  return { ctx, w, h }
}

function path(ctx: CanvasRenderingContext2D, pts: Pt[], close: boolean) {
  ctx.beginPath()
  for (let i = 0; i < pts.length; i++) i ? ctx.lineTo(pts[i].x, pts[i].y) : ctx.moveTo(pts[i].x, pts[i].y)
  if (close) ctx.closePath()
}

function polyline(ctx: CanvasRenderingContext2D, flat: number[]) {
  ctx.beginPath()
  for (let i = 0; i < flat.length; i += 2) i ? ctx.lineTo(flat[i], flat[i + 1]) : ctx.moveTo(flat[i], flat[i + 1])
}

export function drawTrack(canvas: HTMLCanvasElement, eng: Engine, ov: Overlays) {
  const f = fit(canvas)
  if (!f || !eng.track || !eng.cars.length) return
  const { ctx, w, h } = f, t = eng.track

  ctx.fillStyle = '#070a14'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = 'rgba(148,163,184,0.045)'
  ctx.lineWidth = 1
  for (let x = 0; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke() }
  for (let y = 0; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() }

  const sc = Math.min(w / t.w, h / t.h)
  ctx.save()
  ctx.translate((w - t.w * sc) / 2, (h - t.h * sc) / 2)
  ctx.scale(sc, sc)
  const lw = 1 / sc

  ctx.save()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#161d33'
  ctx.lineWidth = t.half * 2
  path(ctx, t.c, true); ctx.stroke()
  ctx.strokeStyle = 'rgba(56,189,248,0.035)'
  ctx.lineWidth = t.half * 2 - 10
  path(ctx, t.c, true); ctx.stroke()
  ctx.restore()

  ctx.save()
  ctx.shadowColor = 'rgba(56,189,248,0.35)'
  ctx.shadowBlur = 12
  ctx.strokeStyle = 'rgba(148,163,184,0.5)'
  ctx.lineWidth = 1.6 * lw
  path(ctx, t.outer, true); ctx.stroke()
  path(ctx, t.inner, true); ctx.stroke()
  ctx.restore()

  ctx.setLineDash([7 * lw, 13 * lw])
  ctx.strokeStyle = 'rgba(56,189,248,0.16)'
  ctx.lineWidth = 1.2 * lw
  path(ctx, t.c, true); ctx.stroke()
  ctx.setLineDash([])

  const p0 = t.c[0], tg0 = t.tan[0]
  ctx.strokeStyle = 'rgba(226,232,240,0.55)'
  ctx.lineWidth = 3.4 * lw
  ctx.beginPath()
  ctx.moveTo(p0.x - tg0.nx * t.half, p0.y - tg0.ny * t.half)
  ctx.lineTo(p0.x + tg0.nx * t.half, p0.y + tg0.ny * t.half)
  ctx.stroke()

  // cones
  for (const c of eng.cones) {
    ctx.fillStyle = 'rgba(251,146,60,0.20)'
    ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, 6.284); ctx.fill()
    ctx.strokeStyle = 'rgba(251,146,60,0.75)'
    ctx.lineWidth = 2 * lw
    ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, 6.284); ctx.stroke()
  }

  if (ov.showTrails) {
    for (let k = 0; k < eng.paths.length; k++) {
      const a = 0.05 + 0.11 * (k / Math.max(1, eng.paths.length - 1))
      ctx.strokeStyle = `rgba(129,140,248,${a})`
      ctx.lineWidth = 1.6 * lw
      polyline(ctx, eng.paths[k]); ctx.stroke()
    }
  }

  // Non-focus cars first (dim), focus car last so it sits on top.
  const active = eng.activeCars()
  const order: number[] = []
  for (let i = 0; i < active; i++) if (i !== eng.focus) order.push(i)
  order.push(eng.focus)

  for (const ci of order) {
    const car = eng.cars[ci]
    const isFocus = ci === eng.focus
    const alpha = isFocus ? 1 : 0.28

    // current path
    ctx.strokeStyle = isFocus ? 'rgba(56,189,248,0.55)' : 'rgba(56,189,248,0.12)'
    ctx.lineWidth = (isFocus ? 2 : 1.2) * lw
    polyline(ctx, car.path); ctx.stroke()

    if (isFocus && ov.showLidar && eng.live.obs) {
      const half = ov.fov / 2
      for (let b = 0; b < ov.beams; b++) {
        const a = car.h - half + (ov.beams === 1 ? half : (b / (ov.beams - 1)) * ov.fov)
        const d = eng.live.obs[b] * ov.range
        const ex = car.x + Math.cos(a) * d, ey = car.y + Math.sin(a) * d
        const g = ctx.createLinearGradient(car.x, car.y, ex, ey)
        g.addColorStop(0, 'rgba(56,189,248,0.42)')
        g.addColorStop(1, 'rgba(56,189,248,0.03)')
        ctx.strokeStyle = g
        ctx.lineWidth = 1.1 * lw
        ctx.beginPath(); ctx.moveTo(car.x, car.y); ctx.lineTo(ex, ey); ctx.stroke()
        ctx.fillStyle = 'rgba(125,211,252,0.75)'
        ctx.beginPath(); ctx.arc(ex, ey, 2 * lw, 0, 6.284); ctx.fill()
      }
    }
    if (isFocus && ov.showUltra) {
      ctx.strokeStyle = 'rgba(251,191,36,0.4)'
      ctx.lineWidth = 1.2 * lw
      ctx.beginPath()
      ctx.moveTo(car.x, car.y)
      ctx.arc(car.x, car.y, ov.ultraRange, car.h - ov.ultraWidth / 2, car.h + ov.ultraWidth / 2)
      ctx.closePath(); ctx.stroke()
    }
    if (isFocus && ov.showCam) {
      const cx = car.x + Math.cos(car.h) * 300, cy = car.y + Math.sin(car.h) * 300
      ctx.strokeStyle = 'rgba(45,212,191,0.4)'
      ctx.lineWidth = 1.2 * lw
      ctx.strokeRect(cx - ov.camW / 2, cy - ov.camH / 2, ov.camW, ov.camH)
    }

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(car.x, car.y)
    ctx.rotate(car.h)
    if (isFocus) {
      const cone = ctx.createLinearGradient(0, 0, 176, 0)
      cone.addColorStop(0, 'rgba(45,212,191,0.22)')
      cone.addColorStop(1, 'rgba(45,212,191,0)')
      ctx.fillStyle = cone
      ctx.beginPath()
      ctx.moveTo(19, -9); ctx.lineTo(176, -48); ctx.lineTo(176, 48); ctx.lineTo(19, 9)
      ctx.closePath(); ctx.fill()
      ctx.shadowColor = 'rgba(45,212,191,0.85)'
      ctx.shadowBlur = 30
    }
    ctx.fillStyle = isFocus ? '#2dd4bf' : '#64748b'
    ctx.beginPath()
    const rr = 9, W = 76, H = 37
    ctx.moveTo(-W / 2 + rr, -H / 2)
    ctx.arcTo(W / 2, -H / 2, W / 2, H / 2, rr)
    ctx.arcTo(W / 2, H / 2, -W / 2, H / 2, rr)
    ctx.arcTo(-W / 2, H / 2, -W / 2, -H / 2, rr)
    ctx.arcTo(-W / 2, -H / 2, W / 2, -H / 2, rr)
    ctx.closePath(); ctx.fill()
    ctx.shadowBlur = 0
    if (isFocus) {
      ctx.fillStyle = 'rgba(5,7,15,0.5)'
      ctx.fillRect(-5, -H / 2 + 5, 17, H - 10)
    }
    ctx.restore()
  }

  ctx.restore()

  if (Math.abs(eng.live.lat) > t.half - 18) {
    ctx.strokeStyle = 'rgba(251,113,133,0.55)'
    ctx.lineWidth = 2
    ctx.strokeRect(1, 1, w - 2, h - 2)
  }
}

const NODE_CAP = 16

export function drawNet(canvas: HTMLCanvasElement, eng: Engine, scrub: number) {
  const f = fit(canvas)
  if (!f || !eng.policy) return
  const { ctx, w, h } = f
  const snap = eng.snapAt(scrub)
  const useSnap = scrub >= 0 && !!snap
  const layers = eng.policy.layers
  const cols = [eng.policy.inSize, ...layers.map(l => l.outSize)]
  const padX = Math.max(26, w * 0.05), padY = 34
  const gapX = (w - padX * 2) / Math.max(1, cols.length - 1)
  const maxShown = Math.max(...cols.map(n => Math.min(n, NODE_CAP)))
  const spacing = Math.max(6, Math.min(30, (h - padY * 2) / Math.max(1, maxShown - 1)))
  const NR = Math.max(2.6, Math.min(6.5, spacing * 0.26))
  const nodes = cols.map((n, ci) => {
    const shown = Math.min(n, NODE_CAP)
    const y0 = h / 2 - spacing * (shown - 1) / 2
    const arr = []
    for (let i = 0; i < shown; i++) arr.push({ x: padX + gapX * ci, y: y0 + spacing * i, i })
    return { arr, total: n, shown }
  })

  const acts: (Float32Array | null)[] = [eng.live.obs, ...layers.map(l => l.y)]

  for (let li = 0; li < layers.length; li++) {
    const L = layers[li], A = nodes[li], B = nodes[li + 1]
    const W = useSnap && snap ? snap.weights[li] : L.weights
    let mx = 0.001
    for (let i = 0; i < W.length; i++) mx = Math.max(mx, Math.abs(W[i]))
    for (let a = 0; a < A.arr.length; a++) for (let b = 0; b < B.arr.length; b++) {
      const wv = W[b * L.inSize + a] || 0, m = Math.abs(wv) / mx
      if (m < 0.06) continue
      ctx.strokeStyle = wv > 0 ? `rgba(56,189,248,${0.06 + m * 0.5})` : `rgba(251,113,133,${0.06 + m * 0.5})`
      ctx.lineWidth = 0.35 + m * 1.7
      ctx.beginPath(); ctx.moveTo(A.arr[a].x, A.arr[a].y); ctx.lineTo(B.arr[b].x, B.arr[b].y); ctx.stroke()
    }
  }

  // Amber pulses sweeping output → input, one layer per animation segment, while a PPO
  // update is in progress. The engine has no per-frame backprop-animation object (that was
  // the old imitation-learning trainer's `bp`); instead we derive the sweep purely from
  // wall-clock time and read the most recent snapshot for gradient magnitude.
  if (eng.phase === 'update') {
    const n = layers.length
    const prog = (performance.now() % 900) / 900
    const seg = 1 / n, idx = Math.min(n - 1, Math.floor(prog / seg))
    const li = n - 1 - idx, local = (prog - idx * seg) / seg
    const A = nodes[li], B = nodes[li + 1]
    const snap = eng.snaps[eng.snaps.length - 1]
    const gm = Math.min(1, ((snap ? snap.grads[li] : 0) || 0) * 260)
    ctx.save()
    ctx.strokeStyle = `rgba(251,191,36,${0.22 + 0.4 * gm})`
    ctx.lineWidth = 1 + gm * 1.4
    for (let b = 0; b < B.arr.length; b += 2) {
      const bx = B.arr[b].x, by = B.arr[b].y
      for (let a = 0; a < A.arr.length; a += 4) {
        const ax = A.arr[a].x, ay = A.arr[a].y
        const px = bx + (ax - bx) * local, py = by + (ay - by) * local
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + (ax - px) * 0.16, py + (ay - py) * 0.16); ctx.stroke()
      }
    }
    ctx.restore()
  }

  const names = ['input', ...layers.map((_, i) => i === layers.length - 1 ? 'output' : 'h' + (i + 1))]
  for (let ci = 0; ci < nodes.length; ci++) {
    const A = nodes[ci], av = acts[ci]
    for (const nd of A.arr) {
      const m = Math.min(1, av ? Math.abs(av[nd.i] || 0) : 0)
      ctx.fillStyle = `rgba(56,189,248,${0.08 + m * 0.85})`
      if (m > 0.5) { ctx.shadowColor = 'rgba(56,189,248,0.7)'; ctx.shadowBlur = NR * 2 }
      ctx.beginPath(); ctx.arc(nd.x, nd.y, NR, 0, 6.284); ctx.fill()
      ctx.shadowBlur = 0
      ctx.strokeStyle = 'rgba(148,163,184,0.32)'
      ctx.lineWidth = 0.7
      ctx.beginPath(); ctx.arc(nd.x, nd.y, NR, 0, 6.284); ctx.stroke()
    }
    const cx = A.arr[0] ? A.arr[0].x : 0, last = A.arr[A.arr.length - 1]
    ctx.textAlign = 'center'
    if (A.total > A.shown && last) {
      ctx.fillStyle = '#475569'
      ctx.font = "500 11px 'JetBrains Mono', monospace"
      ctx.fillText('⋮', cx, last.y + spacing * 0.85)
    }
    ctx.fillStyle = '#64748b'
    ctx.font = "600 9px 'JetBrains Mono', monospace"
    ctx.fillText(names[ci] + ' ' + A.total, cx, h - 6)
  }
  ctx.textAlign = 'left'
}

export function drawReturn(canvas: HTMLCanvasElement, eng: Engine, scrub: number) {
  const f = fit(canvas)
  if (!f) return
  const { ctx, w, h } = f, snaps = eng.snaps
  const padL = 34, padR = 6, padT = 8, padB = 15
  ctx.strokeStyle = 'rgba(148,163,184,0.08)'
  ctx.lineWidth = 1
  for (let i = 0; i <= 3; i++) {
    const y = padT + (h - padT - padB) * i / 3
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(w - padR, y); ctx.stroke()
  }
  if (snaps.length < 2) {
    ctx.fillStyle = '#334155'
    ctx.font = "500 10px 'JetBrains Mono', monospace"
    ctx.fillText('waiting for update 2…', padL + 4, h / 2)
    return
  }
  let lo = Infinity, hi = -Infinity
  for (const s of snaps) { lo = Math.min(lo, s.meanReturn); hi = Math.max(hi, s.meanReturn) }
  if (hi - lo < 1e-6) { hi = lo + 1 }
  // Higher return is better, so unlike the old loss chart (which inverted so the best value
  // sat at the top), this plots value directly: higher return renders higher on the chart.
  const sc = (v: number) => padT + (h - padT - padB) * (1 - (v - lo) / (hi - lo))
  const xs = (i: number) => padL + (w - padL - padR) * (snaps.length === 1 ? 0 : i / (snaps.length - 1))

  ctx.fillStyle = '#475569'
  ctx.font = "500 8.5px 'JetBrains Mono', monospace"
  ctx.fillText(hi.toFixed(1), 2, padT + 7)
  ctx.fillText(lo.toFixed(1), 2, h - padB)
  ctx.fillText('update ' + snaps[0].update, padL, h - 3)
  ctx.textAlign = 'right'
  ctx.fillText(String(snaps[snaps.length - 1].update), w - padR, h - 3)
  ctx.textAlign = 'left'

  ctx.beginPath()
  snaps.forEach((s, i) => i ? ctx.lineTo(xs(i), sc(s.meanReturn)) : ctx.moveTo(xs(i), sc(s.meanReturn)))
  ctx.save()
  ctx.lineTo(xs(snaps.length - 1), h - padB)
  ctx.lineTo(xs(0), h - padB)
  ctx.closePath()
  const g = ctx.createLinearGradient(0, padT, 0, h - padB)
  g.addColorStop(0, 'rgba(52,211,153,0.22)')
  g.addColorStop(1, 'rgba(52,211,153,0)')
  ctx.fillStyle = g
  ctx.fill()
  ctx.restore()
  ctx.beginPath()
  snaps.forEach((s, i) => i ? ctx.lineTo(xs(i), sc(s.meanReturn)) : ctx.moveTo(xs(i), sc(s.meanReturn)))
  ctx.strokeStyle = '#34d399'
  ctx.lineWidth = 1.8
  ctx.stroke()

  // policy loss, rescaled to the same box purely for shape
  let plo = Infinity, phi = -Infinity
  for (const s of snaps) { plo = Math.min(plo, s.policyLoss); phi = Math.max(phi, s.policyLoss) }
  if (phi - plo > 1e-9) {
    const psc = (v: number) => padT + (h - padT - padB) * (1 - (v - plo) / (phi - plo))
    ctx.setLineDash([3, 3])
    ctx.beginPath()
    snaps.forEach((s, i) => i ? ctx.lineTo(xs(i), psc(s.policyLoss)) : ctx.moveTo(xs(i), psc(s.policyLoss)))
    ctx.strokeStyle = 'rgba(56,189,248,0.6)'
    ctx.lineWidth = 1.2
    ctx.stroke()
    ctx.setLineDash([])
  }

  const si = scrub >= 0 ? scrub : snaps.length - 1
  if (snaps[si]) {
    const x = xs(si)
    ctx.strokeStyle = 'rgba(226,232,240,0.35)'
    ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, h - padB); ctx.stroke()
    ctx.fillStyle = '#e2e8f0'
    ctx.beginPath(); ctx.arc(x, sc(snaps[si].meanReturn), 2.6, 0, 6.284); ctx.fill()
  }
}

export function drawHist(canvas: HTMLCanvasElement, eng: Engine, scrub: number) {
  const f = fit(canvas)
  if (!f) return
  const { ctx, w, h } = f
  const snap = eng.snapAt(scrub)
  if (!snap) {
    ctx.fillStyle = '#334155'
    ctx.font = "500 10px 'JetBrains Mono', monospace"
    ctx.fillText('after the first update…', 4, h / 2)
    return
  }
  const rows = snap.hist.length, rowH = h / rows, padL = 42
  for (let r = 0; r < rows; r++) {
    const bins = snap.hist[r], b0 = snap.hist0[r]
    const y1 = rowH * (r + 1) - 6, hh = rowH - 12, bw = (w - padL - 6) / bins.length
    ctx.fillStyle = '#64748b'
    ctx.font = "500 8.5px 'JetBrains Mono', monospace"
    ctx.fillText('L' + (r + 1), 4, y1 - hh / 2 + 3)
    ctx.strokeStyle = 'rgba(148,163,184,0.14)'
    ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(padL, y1 + 1); ctx.lineTo(w - 6, y1 + 1); ctx.stroke()
    const midX = padL + (w - padL - 6) / 2
    ctx.strokeStyle = 'rgba(148,163,184,0.12)'
    ctx.beginPath(); ctx.moveTo(midX, y1 - hh); ctx.lineTo(midX, y1); ctx.stroke()
    for (let i = 0; i < bins.length; i++) {
      ctx.fillStyle = 'rgba(56,189,248,0.62)'
      ctx.fillRect(padL + bw * i + 0.5, y1 - bins[i] * hh, bw - 1, bins[i] * hh)
    }
    // outline: where this layer's weights started
    ctx.strokeStyle = 'rgba(148,163,184,0.4)'
    ctx.lineWidth = 0.9
    ctx.beginPath()
    for (let i = 0; i < b0.length; i++) {
      const x = padL + bw * i
      if (!i) ctx.moveTo(x, y1 - b0[i] * hh)
      ctx.lineTo(x, y1 - b0[i] * hh)
      ctx.lineTo(x + bw, y1 - b0[i] * hh)
    }
    ctx.stroke()
  }
  ctx.fillStyle = '#475569'
  ctx.font = "500 8px 'JetBrains Mono', monospace"
  ctx.fillText('−1.3', padL, h - 1)
  ctx.textAlign = 'right'
  ctx.fillText('+1.3', w - 6, h - 1)
  ctx.textAlign = 'left'
}

export function drawAct(canvas: HTMLCanvasElement, eng: Engine) {
  const f = fit(canvas)
  if (!f || !eng.policy) return
  const { ctx, w, h } = f
  const rows: { name: string; v: Float32Array | null }[] = [
    { name: 'in', v: eng.live.obs },
    ...eng.policy.layers.map((l, i) => ({ name: 'L' + (i + 1), v: l.y }))
  ]
  const padL = 26, rowH = h / rows.length
  rows.forEach((r, ri) => {
    ctx.fillStyle = '#64748b'
    ctx.font = "500 8.5px 'JetBrains Mono', monospace"
    ctx.fillText(r.name, 3, rowH * ri + rowH / 2 + 3)
    if (!r.v) return
    const n = r.v.length, cw = (w - padL - 4) / n, ch = rowH - 5
    for (let i = 0; i < n; i++) {
      const v = r.v[i], m = Math.min(1, Math.abs(v))
      ctx.fillStyle = v >= 0 ? `rgba(56,189,248,${0.07 + m * 0.9})` : `rgba(251,113,133,${0.07 + m * 0.9})`
      ctx.fillRect(padL + cw * i, rowH * ri + 2.5, Math.max(1, cw - 1.2), ch)
    }
  })
}
