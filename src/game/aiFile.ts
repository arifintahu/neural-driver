// An AI as a file: for keeping, sharing, and for the ready-made drivers.

import type { Weights } from '../core/pilot'
import { readStudent, type Student } from '../core/student'

const KIND = 'neural-driver-ai'

/** `decimals` makes the file smaller at the cost of a little precision. */
export function exportAi(s: Student, decimals?: number): string {
  const list = (a: Float32Array) => Array.from(a, n => decimals === undefined ? n : +n.toFixed(decimals))
  const plain = (w: Weights) => ({ policy: w.policy.map(list), value: w.value.map(list), logStd: list(w.logStd) })
  return JSON.stringify({
    kind: KIND, ...s, latest: plain(s.latest), best: plain(s.best), bySensors: s.bySensors && each(s.bySensors, plain)
  })
}

export function importAi(text: string): Student | 'oldVersion' | 'notAnAi' {
  try {
    const { kind, ...file } = JSON.parse(text)
    if (kind === undefined && file.layers && file.inSize) return 'oldVersion'
    if (kind !== KIND) return 'notAnAi'
    const student = { ...file, latest: weights(file.latest), best: weights(file.best) }
    if (file.bySensors) student.bySensors = each(file.bySensors, weights)
    return readStudent(student) ?? 'notAnAi'
  } catch {
    return 'notAnAi'
  }
}

const each = <A, B>(all: Record<string, A>, change: (a: A) => B): Record<string, B> =>
  Object.fromEntries(Object.entries(all).map(([key, a]) => [key, change(a)]))

/** Throws for anything that is not a number, because a typed array would turn it into 0. */
function weights(w: Record<keyof Weights, unknown>): Weights {
  const list = (a: unknown) => {
    if (!Array.isArray(a) || !a.every(Number.isFinite)) throw new Error('not numbers')
    return Float32Array.from(a)
  }
  const lists = (a: unknown) => (a as unknown[]).map(list)
  return { policy: lists(w.policy), value: lists(w.value), logStd: list(w.logStd) }
}
