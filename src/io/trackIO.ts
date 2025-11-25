import { Track } from '../sim/Track'

export function exportTrack(track: Track) {
  const data = JSON.stringify({ inner: track.inner, outer: track.outer, centerline: track.centerline, startX: track.startX, startY: track.startY })
  const blob = new Blob([data], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'track.json'
  a.click()
  URL.revokeObjectURL(url)
}

export async function importTrack(file: File): Promise<Track> {
  const text = await file.text()
  const o = JSON.parse(text)
  const t = new Track(0, 0)
  t.inner = o.inner
  t.outer = o.outer
  t.centerline = o.centerline
  t.startX = o.startX
  t.startY = o.startY
  return t
}
