// Makes the sounds of one car in code, so there are no sound files. Never throws: without sound the game goes on.

import type { CarSound } from './soundModel'

export type Sound = {
  /** Browsers only allow sound from a click or key press on, so this has to be called from one. */
  wake(): void
  /** Null is silence. */
  update(s: CarSound | null): void
  crash(volume: number): void
  setMuted(on: boolean): void
  dispose(): void
}

const LOUDNESS = 0.35
/** Seconds that a change takes, so that nothing clicks. */
const GLIDE = 0.05
const CRASH = 0.4

export function createSound(make = () => new AudioContext()): Sound {
  let car: ReturnType<typeof createCarSound> | null = null, broken = false
  let muted = false, silent = false

  const resume = () => { car!.context.resume().catch(() => {}) }
  const suspend = () => { car!.context.suspend().catch(() => {}) }
  return {
    wake() {
      if (broken) return
      try {
        car ??= createCarSound(make(), muted)
      } catch {
        broken = true
        return
      }
      if (silent) suspend()
      else if (car.context.state !== 'running') resume()
    },
    update(s) {
      const before = silent
      silent = s === null
      if (!car) return
      if (s) {
        if (before) resume()
        car.play(s)
      } else {
        suspend()
      }
    },
    crash(volume) { if (car && !silent) car.crash(volume) },
    setMuted(on) {
      muted = on
      car?.setMuted(on)
    },
    dispose() {
      car?.context.close().catch(() => {})
      car = null
      broken = true
    }
  }
}

function createCarSound(context: AudioContext, muted: boolean) {
  const all = context.createGain(), engine = context.createGain(), tyres = context.createGain()
  const muffle = context.createBiquadFilter(), hiss = context.createBiquadFilter()
  const saw = context.createOscillator(), square = context.createOscillator()
  const noise = context.createBuffer(1, context.sampleRate, context.sampleRate), samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

  all.gain.value = muted ? 0 : LOUDNESS
  engine.gain.value = tyres.gain.value = 0
  all.connect(context.destination)

  saw.type = 'sawtooth'
  square.type = 'square'
  muffle.type = 'lowpass'
  saw.connect(muffle)
  square.connect(muffle)
  muffle.connect(engine).connect(all)
  saw.start()
  square.start()

  const rolling = context.createBufferSource()
  rolling.buffer = noise
  rolling.loop = true
  hiss.type = 'bandpass'
  rolling.connect(hiss).connect(tyres).connect(all)
  rolling.start()

  const glide = (to: AudioParam, value: number) => to.setTargetAtTime(value, context.currentTime, GLIDE)
  return {
    context,
    play({ engineHz, engineVolume, tyreVolume, loose }: CarSound) {
      glide(saw.frequency, engineHz)
      glide(square.frequency, engineHz / 2)
      glide(muffle.frequency, 200 + engineHz * 5)
      glide(engine.gain, engineVolume)
      // Gravel rumbles and tarmac squeals.
      glide(hiss.frequency, loose ? 300 : 1400)
      glide(tyres.gain, tyreVolume)
    },
    crash(volume: number) {
      if (volume <= 0) return
      const burst = context.createBufferSource(), low = context.createBiquadFilter(), gain = context.createGain(), now = context.currentTime
      burst.buffer = noise
      low.type = 'lowpass'
      low.frequency.value = 900
      gain.gain.setValueAtTime(volume * 2, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + CRASH)
      burst.connect(low).connect(gain).connect(all)
      burst.start(now)
      burst.stop(now + CRASH)
    },
    setMuted(on: boolean) { all.gain.setTargetAtTime(on ? 0 : LOUDNESS, context.currentTime, 0.01) }
  }
}
