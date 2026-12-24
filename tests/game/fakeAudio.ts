import { vi } from 'vitest'

/** Counts and remembers what is made, without any sound. */
export function fakeAudio(resume: () => Promise<void> = async () => {}) {
  const param = () => {
    const p = { value: 0, setTargetAtTime: (v: number) => { p.value = v }, setValueAtTime: (v: number) => { p.value = v }, exponentialRampToValueAtTime() {} }
    return p
  }
  const nodes: { kind: string; gain: { value: number } }[] = []
  const node = (kind: string) => () => {
    const made = {
      kind, type: '', buffer: null, loop: false, gain: param(), frequency: param(), Q: param(),
      connect: (to: unknown) => to, disconnect() {}, start: vi.fn(), stop: vi.fn()
    }
    nodes.push(made)
    return made
  }
  const context = {
    state: 'running', currentTime: 0, sampleRate: 8000, destination: {}, nodes,
    createGain: node('gain'), createOscillator: node('oscillator'), createBiquadFilter: node('filter'), createBufferSource: node('source'),
    createBuffer: (_: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
    resume: vi.fn(() => resume().then(() => { context.state = 'running' })),
    suspend: vi.fn(async () => { context.state = 'suspended' }),
    close: vi.fn(async () => { context.state = 'closed' })
  }
  return context
}
export const asContext = (fake: ReturnType<typeof fakeAudio>) => fake as unknown as AudioContext
