const WINDOW = 3000

/** How fast the picture was drawn in the last 3 seconds. */
export function createSpeedMeter() {
  let frames: number[] = [], total = 0
  return {
    frame(ms: number) {
      frames.push(ms)
      total += ms
      while (total > WINDOW && frames.length > 1) total -= frames.shift()!
    },
    read: () => ({ fps: total ? frames.length * 1000 / total : 0, slowest: Math.max(0, ...frames) })
  }
}
