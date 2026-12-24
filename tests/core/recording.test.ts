import { expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { createDrive, isClean, resetCar, stepDrive, type Drive } from '../../src/core/drive'
import { createRecorder, isRecording, type Taught } from '../../src/core/recording'
import { driveByScript } from '../../src/core/scriptedDriver'
import phase2 from '../fixtures/phase-2-drive.json'
import type { Input } from '../../src/core/vehicle'

const make = () => createDrive({ type: 'coast', seed: 1, weather: 'clear', obstacles: 'none' }, CROSSOVER, false)

/** Drives the whole road by script. `change` may replace the input, and `resetAt` puts the car back at those steps. */
function record(resetAt: number[] = [], change: (i: Input, k: number, d: Drive) => Input = i => i) {
  const d = make(), recorder = createRecorder()
  for (let k = 0; d.status !== 'finished'; k++) {
    if (resetAt.includes(k)) recorder.setback(resetCar(d, 'reset'))
    recorder.before(d)
    const event = stepDrive(d, change(driveByScript(d), k, d))
    recorder.after(d, event)
  }
  return { d, result: recorder.finish(d) }
}

it('records what was seen and done, 50 times a second', () => {
  const { d, result } = record(), { recording, cutSeconds, cutFor } = result as Taught
  expect(recording.count).toBe(d.steps)
  expect(recording.inputs).toHaveLength(d.steps * 35)
  expect(recording.actions).toHaveLength(d.steps * 2)
  expect([recording.version, recording.car, recording.route]).toEqual([2, 'crossover', d.route.spec])
  expect([cutSeconds, cutFor]).toEqual([0, []])
  // The car stands still at first, and the script goes at full throttle.
  expect(recording.inputs[30]).toBe(0)
  expect(recording.actions[1]).toBe(1)
})

it('cuts 3 seconds before a setback', () => {
  const { d, result } = record([3000])
  expect(result).toMatchObject({ cutSeconds: 3, cutFor: ['setback'] })
  expect((result as Taught).recording.count).toBe(d.steps - 150)
})

it('does not cut the same moment twice', () => {
  expect(record([3000, 3050]).result).toMatchObject({ cutSeconds: 4 })
})

it('cuts reversing and the handbrake', () => {
  const pulled = record([], (i, k) => k >= 3000 && k < 3025 ? { ...i, handbrake: 1 } : i)
  expect(pulled.result).toMatchObject({ cutSeconds: 0.5, cutFor: ['handbrake'] })
  const reversed = record([], (i, k) => k >= 1000 && k < 1600 ? { steer: 0, throttle: 0, brake: 1, handbrake: 0 } : i)
  expect((reversed.result as Taught).cutFor).toEqual(['reversing'])
  expect((reversed.result as Taught).cutSeconds).toBeGreaterThan(3)
})

it('refuses what cannot be taught', () => {
  const d = make(), recorder = createRecorder()
  recorder.before(d)
  recorder.after(d, stepDrive(d, driveByScript(d)))
  expect(recorder.finish(d)).toBe('unfinished')
  const swapped = record()
  swapped.d.swapped = true
  expect(isClean(swapped.d)).toBe(false)
  expect(createRecorder().finish(swapped.d)).toBe('swapped')
})

it('needs one minute', () => {
  const usable = (samples: number) => {
    const d = make(), recorder = createRecorder()
    for (let k = 0; k < samples; k++) {
      recorder.before(d)
      recorder.after(d, stepDrive(d, driveByScript(d)))
    }
    d.status = 'finished'
    return recorder.finish(d)
  }
  expect(usable(2999)).toBe('tooShort')
  expect(usable(3000)).toMatchObject({ recording: { count: 3000 } })
})

it('does not record before the clock starts', () => {
  const d = make(), recorder = createRecorder()
  const idle = { left: false, right: false, up: false, down: false, handbrake: false }
  for (let k = 0; k < 4000; k++) {
    recorder.before(d)
    recorder.after(d, stepDrive(d, idle))
  }
  d.status = 'finished'
  expect(recorder.finish(d)).toBe('tooShort')
})

it('accepts a drive saved by phase 2, and every road and car, but nothing unknown', () => {
  const old = { ...phase2, inputs: Float32Array.from(phase2.inputs), actions: Float32Array.from(phase2.actions) }
  expect(isRecording(old)).toBe(true)
  expect(isRecording({ ...old, car: 'track', route: { type: 'circuit', seed: 4, weather: 'night', obstacles: 'none' } })).toBe(true)
  expect(isRecording({ ...old, car: 'tank' })).toBe(false)
  for (const change of [{ type: 'moon' }, { weather: 'hail' }, { seed: NaN }]) {
    expect(isRecording({ ...old, route: { ...old.route, ...change } })).toBe(false)
  }
})

it('refuses an old drive in fog, because it saw through it', () => {
  const list = { inputs: new Float32Array(35), actions: new Float32Array(2) }
  const saved = (version: number, weather: string) =>
    isRecording({ version, car: 'suv', count: 1, route: { type: 'coast', seed: 1, weather, obstacles: 'some' }, ...list })
  expect([saved(1, 'clear'), saved(1, 'rain'), saved(1, 'fog')]).toEqual([true, true, false])
  expect([saved(2, 'clear'), saved(2, 'fog'), saved(3, 'clear')]).toEqual([true, true, false])
})
