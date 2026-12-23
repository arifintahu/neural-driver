// Seeded randomness, noise and small numeric helpers shared by the simulation.

/** Small fast seeded generator, so every road can be rebuilt from its seed. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

/** Wraps an angle to (-pi, pi]. */
export function wrapPi(a: number): number {
  const t = a % (Math.PI * 2)
  return t > Math.PI ? t - Math.PI * 2 : t <= -Math.PI ? t + Math.PI * 2 : t
}

function hash(i: number, j: number): number {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Smooth value noise in 0..1. */
export function noise2(x: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(z)
  const u = smoothstep(0, 1, x - i), v = smoothstep(0, 1, z - j)
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v)
}

/** Layered noise, roughly 0..1. */
export function fbm(x: number, z: number, octaves: number): number {
  let amp = 0.5, sum = 0
  for (let k = 0; k < octaves; k++) {
    sum += amp * noise2(x, z)
    x = x * 2.03 + 17
    z = z * 2.03 + 9
    amp *= 0.5
  }
  return sum
}
