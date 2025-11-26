import { Track } from '../sim/Track'

export interface TrackPreset {
    name: string
    generate: (width: number, height: number) => Track
}

function createTrackFromParametric(
    width: number,
    height: number,
    fn: (t: number, w: number, h: number) => { x: number, y: number },
    points: number = 200,
    trackWidth: number = 80
): Track {
    const t = new Track(width, height)
    t.centerline = []
    t.inner = []
    t.outer = []
    t.trackWidth = trackWidth
    t.points = points

    // Generate centerline
    for (let i = 0; i < points; i++) {
        const theta = (i / points) * Math.PI * 2
        t.centerline.push(fn(theta, width, height))
    }

    // Generate inner/outer based on normals
    for (let i = 0; i < points; i++) {
        const p = t.centerline[i]
        const prev = t.centerline[(i - 1 + points) % points]
        const next = t.centerline[(i + 1) % points]

        const dx = next.x - prev.x
        const dy = next.y - prev.y
        const len = Math.hypot(dx, dy)
        const nx = -dy / len
        const ny = dx / len

        t.inner.push({ x: p.x - nx * trackWidth, y: p.y - ny * trackWidth })
        t.outer.push({ x: p.x + nx * trackWidth, y: p.y + ny * trackWidth })
    }

    t.startX = t.centerline[0].x
    t.startY = t.centerline[0].y
    return t
}

export const TRACK_PRESETS: TrackPreset[] = [
    {
        name: 'Oval (Default)',
        generate: (w, h) => createTrackFromParametric(w, h, (t, width, height) => {
            const rx = width * 0.35
            const ry = height * 0.25
            return {
                x: width / 2 + Math.cos(t) * rx,
                y: height / 2 + Math.sin(t) * ry
            }
        })
    },
    {
        name: 'Figure 8',
        generate: (w, h) => createTrackFromParametric(w, h, (t, width, height) => {
            const scale = Math.min(width, height) * 0.35
            return {
                x: width / 2 + Math.sin(t) * scale * 1.2,
                y: height / 2 + Math.sin(t) * Math.cos(t) * scale * 2
            }
        })
    },
    {
        name: 'Kidney Bean',
        generate: (w, h) => createTrackFromParametric(w, h, (t, width, height) => {
            const scale = Math.min(width, height) * 0.15
            const x = Math.cos(t) * 2.5
            const y = Math.sin(t) + Math.sin(2 * t) * 0.5
            return {
                x: width / 2 + x * scale,
                y: height / 2 + y * scale * 1.5
            }
        })
    },
    {
        name: 'Rectangular',
        generate: (w, h) => createTrackFromParametric(w, h, (t, width, height) => {
            const scale = Math.min(width, height) * 0.35
            // Superellipse-ish
            const c = Math.cos(t)
            const s = Math.sin(t)
            const sgnC = c > 0 ? 1 : -1
            const sgnS = s > 0 ? 1 : -1
            return {
                x: width / 2 + sgnC * Math.pow(Math.abs(c), 0.3) * scale * 1.2,
                y: height / 2 + sgnS * Math.pow(Math.abs(s), 0.3) * scale
            }
        })
    },
    {
        name: 'Winding',
        generate: (w, h) => createTrackFromParametric(w, h, (t, width, height) => {
            const scale = Math.min(width, height) * 0.3
            const r = scale * (1 + 0.2 * Math.sin(3 * t) + 0.1 * Math.cos(5 * t))
            return {
                x: width / 2 + Math.cos(t) * r * 1.2,
                y: height / 2 + Math.sin(t) * r
            }
        })
    }
]
