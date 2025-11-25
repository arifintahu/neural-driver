import { Track } from '../sim/Track'

function pointInPolygon(x: number, y: number, poly: Array<{ x: number; y: number }>): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y
    const xj = poly[j].x, yj = poly[j].y
    const intersect = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi + 1e-9) + xi)
    if (intersect) inside = !inside
  }
  return inside
}

export function isOnTrack(track: Track, x: number, y: number): boolean {
  const insideOuter = pointInPolygon(x, y, track.outer)
  const insideInner = pointInPolygon(x, y, track.inner)
  return insideOuter && !insideInner
}
