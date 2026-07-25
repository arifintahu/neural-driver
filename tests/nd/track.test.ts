import { describe, expect, it } from 'vitest'
import { arcAdvance, buildTrack, lateral, nearest, TRACKS, TRACK_HALF } from '../../src/nd/track'

describe('buildTrack', () => {
  it('builds every preset with consistent array lengths', () => {
    for (const name of Object.keys(TRACKS)) {
      const t = buildTrack(name)
      expect(t.N).toBe(700)
      expect(t.c.length).toBe(t.N)
      expect(t.inner.length).toBe(t.N)
      expect(t.outer.length).toBe(t.N)
      expect(t.tan.length).toBe(t.N)
      expect(t.half).toBe(TRACK_HALF)
    }
  })

  it('computes a lap length matching the summed segment lengths', () => {
    const t = buildTrack('Winding')
    let sum = 0
    for (let i = 0; i < t.N; i++) {
      const a = t.c[i], b = t.c[(i + 1) % t.N]
      sum += Math.hypot(b.x - a.x, b.y - a.y)
    }
    expect(t.lapLength).toBeCloseTo(sum, 3)
    expect(t.lapLength).toBeGreaterThan(1000)
  })

  it('places centerline points at zero lateral offset', () => {
    const t = buildTrack('Kidney')
    for (let i = 0; i < t.N; i += 37) {
      expect(Math.abs(lateral(t, t.c[i].x, t.c[i].y))).toBeLessThan(1)
    }
  })

  it('finds the nearest index for points on the centerline', () => {
    const t = buildTrack('Oval')
    for (const i of [0, 100, 350, 699]) {
      expect(nearest(t, t.c[i].x, t.c[i].y)).toBe(i)
    }
  })
})

describe('arcAdvance', () => {
  it('is positive moving along the tangent and negative against it', () => {
    const t = buildTrack('Oval')
    const i = 120
    const p = t.c[i], tg = t.tan[i]
    const fwd = arcAdvance(t, i, p.x, p.y, p.x + tg.x * 10, p.y + tg.y * 10)
    const back = arcAdvance(t, i, p.x, p.y, p.x - tg.x * 10, p.y - tg.y * 10)
    expect(fwd).toBeCloseTo(10, 4)
    expect(back).toBeCloseTo(-10, 4)
  })

  it('ignores purely lateral movement', () => {
    const t = buildTrack('Oval')
    const i = 200
    const p = t.c[i], tg = t.tan[i]
    expect(arcAdvance(t, i, p.x, p.y, p.x + tg.nx * 25, p.y + tg.ny * 25)).toBeCloseTo(0, 4)
  })
})
