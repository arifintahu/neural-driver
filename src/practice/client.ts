// The page's side of practice. At most one worker runs, and only its messages get through.

import type { FromWorker, Speed, Start, ToWorker } from './messages'

export type PracticeClient = {
  start(m: Start): void
  setSpeed(s: Speed): void
  stop(): void
  /** Returns a function that stops listening. */
  onMessage(listener: (m: FromWorker) => void): () => void
}

const createWorker = () => new Worker(new URL('./practice.worker.ts', import.meta.url), { type: 'module' })

export function createPracticeClient(makeWorker: () => Worker = createWorker): PracticeClient {
  const listeners = new Set<(m: FromWorker) => void>()
  let current: Worker | null = null
  const tell = (m: FromWorker) => listeners.forEach(l => l(m))
  const send = (m: ToWorker) => current?.postMessage(m)

  const client: PracticeClient = {
    start(m) {
      client.stop()
      try {
        const worker = current = makeWorker()
        const fail = (message: string) => {
          if (worker !== current) return
          client.stop()
          tell({ kind: 'failed', message })
        }
        worker.onmessage = (e: MessageEvent<FromWorker>) => { if (worker === current) tell(e.data) }
        worker.onerror = e => {
          e.preventDefault()
          fail(e.message || 'The practice worker could not start.')
        }
        worker.onmessageerror = () => fail('A message from the practice worker could not be read.')
        send(m)
      } catch (e) {
        client.stop()
        tell({ kind: 'failed', message: e instanceof Error ? e.message : String(e) })
      }
    },
    setSpeed: speed => send({ kind: 'speed', speed }),
    stop() {
      current?.terminate()
      current = null
    },
    onMessage(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    }
  }
  return client
}
