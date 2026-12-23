// Records a drive for teaching: what the AI would have seen, and what reached the car.

import { isCarId, type CarSpec } from './cars'
import { DT, type Drive, type DriveEvent } from './drive'
import { toAction } from './pilot'
import { ACT_DIM } from './ppo'
import { isRouteSpec, type RouteSpec } from './route'
import { INPUTS, readInputs } from './sensors'

export type Recording = {
  /** 1 is from before weather changed what the sensors see. */
  version: 1 | 2
  route: RouteSpec
  car: CarSpec['id']
  count: number
  /** `count` times 35 inputs, and `count` times steering and pedals. */
  inputs: Float32Array
  actions: Float32Array
}
export type CutReason = 'setback' | 'reversing' | 'handbrake'
export type Refusal = 'unfinished' | 'swapped' | 'tooShort'
export type Taught = { recording: Recording; cutSeconds: number; cutFor: CutReason[] }

export type Recorder = {
  /** Call right before and right after each `stepDrive`. */
  before(d: Drive): void
  after(d: Drive, event: DriveEvent | null): void
  /** Call when the car was put back outside `stepDrive`. */
  setback(event: DriveEvent): void
  finish(d: Drive): Taught | Refusal
}

const CUT_BEFORE_SETBACK = 3 / DT
const SHORTEST = 60 / DT

export function createRecorder(): Recorder {
  const seen: Float32Array[] = [], done: [number, number][] = [], cut: (CutReason | null)[] = []
  let next: Float32Array | null = null

  const recorder: Recorder = {
    before(d) { next = d.status === 'finished' ? null : readInputs(d) },
    after(d, event) {
      if (!next || d.steps === 0) return
      seen.push(next)
      done.push(toAction(d.applied))
      cut.push(d.car.reversing ? 'reversing' : d.applied.handbrake > 0 ? 'handbrake' : null)
      if (event && event.kind !== 'finish') recorder.setback(event)
    },
    setback() {
      for (let k = Math.max(0, cut.length - CUT_BEFORE_SETBACK); k < cut.length; k++) cut[k] ??= 'setback'
    },
    finish(d) {
      if (d.status !== 'finished') return 'unfinished'
      if (d.swapped) return 'swapped'
      const kept = seen.map((_, k) => k).filter(k => !cut[k])
      if (kept.length < SHORTEST) return 'tooShort'

      const inputs = new Float32Array(kept.length * INPUTS), actions = new Float32Array(kept.length * ACT_DIM)
      kept.forEach((k, i) => {
        inputs.set(seen[k], i * INPUTS)
        actions.set(done[k], i * ACT_DIM)
      })
      return {
        recording: { version: 2, route: d.route.spec, car: d.spec.id, count: kept.length, inputs, actions },
        cutSeconds: (cut.length - kept.length) * DT,
        cutFor: (['setback', 'reversing', 'handbrake'] as const).filter(reason => cut.includes(reason))
      }
    }
  }
  return recorder
}

/** Checks a drive that comes from storage. */
export function isRecording(x: unknown): x is Recording {
  const r = x as Recording | null
  const list = (a: unknown, length: number) => a instanceof Float32Array && a.length === length && a.every(Number.isFinite)
  // An old drive in fog holds bends and obstacles that no sensor can see there.
  return (r?.version === 2 || r?.version === 1 && r.route?.weather !== 'fog') && isCarId(r.car) && isRouteSpec(r.route)
    && r.count > 0 && list(r.inputs, r.count * INPUTS) && list(r.actions, r.count * ACT_DIM)
}
