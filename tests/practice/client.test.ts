import { expect, it } from 'vitest'
import { createPracticeClient } from '../../src/practice/client'
import type { FromWorker, Start } from '../../src/practice/messages'

class FakeWorker {
  onmessage: ((e: { data: FromWorker }) => void) | null = null
  onerror: ((e: { message: string; preventDefault(): void }) => void) | null = null
  onmessageerror: (() => void) | null = null
  received: unknown[] = []
  ended = false
  postMessage(m: unknown) { this.received.push(m) }
  terminate() { this.ended = true }
  say(m: FromWorker) { this.onmessage?.({ data: m }) }
  crash() { this.onerror?.({ message: 'boom', preventDefault() {} }) }
}
const start = { kind: 'start', speed: 16 } as Start
const learning: FromWorker = { kind: 'stage', stage: 'learning' }

function make() {
  const workers: FakeWorker[] = [], got: FromWorker[] = []
  const client = createPracticeClient(() => {
    workers.push(new FakeWorker())
    return workers[workers.length - 1] as unknown as Worker
  })
  client.onMessage(m => got.push(m))
  return { client, workers, got }
}

it('passes messages both ways', () => {
  const { client, workers, got } = make()
  client.start(start)
  client.setSpeed(4)
  workers[0].say(learning)
  expect(workers[0].received).toEqual([start, { kind: 'speed', speed: 4 }])
  expect(got).toEqual([learning])
})

it('starting twice ends the first worker and ignores its messages', () => {
  const { client, workers, got } = make()
  client.start(start)
  client.start(start)
  expect(workers.map(w => w.ended)).toEqual([true, false])
  workers[0].say(learning)
  workers[0].crash()
  expect(got).toEqual([])
  workers[1].say(learning)
  expect(got).toEqual([learning])
})

it('a worker error becomes one failed message', () => {
  const { client, workers, got } = make()
  client.start(start)
  workers[0].crash()
  workers[0].crash()
  expect(got).toEqual([{ kind: 'failed', message: 'boom' }])
  expect(workers[0].ended).toBe(true)
})

it('a worker that cannot be created becomes a failed message', () => {
  const got: FromWorker[] = []
  const client = createPracticeClient(() => { throw new Error('blocked') })
  client.onMessage(m => got.push(m))
  client.start(start)
  expect(got).toEqual([{ kind: 'failed', message: 'blocked' }])
})

it('nothing arrives after stop', () => {
  const { client, workers, got } = make()
  client.start(start)
  client.stop()
  workers[0].say(learning)
  expect(got).toEqual([])
  expect(workers[0].ended).toBe(true)
  client.setSpeed(1)
  client.stop()
})
