// Runs practice outside the page, so that driving stays smooth and practice goes on in a hidden tab.

import type { FromWorker, ToWorker } from './messages'
import { createSession } from './session'

type Scope = { postMessage(m: FromWorker): void; onmessage: ((e: MessageEvent<ToWorker>) => void) | null }
const scope = self as unknown as Scope

let session: ReturnType<typeof createSession> | null = null
// Unlike a timer of 0 ms, a message to itself is not slowed down, and lets a change of speed come in between.
const again = new MessageChannel()
again.port1.onmessage = work

function work() {
  const wait = session!.work()
  if (wait > 0) setTimeout(work, wait)
  else again.port2.postMessage(null)
}

scope.onmessage = ({ data }) => {
  if (data.kind === 'speed') session?.setSpeed(data.speed)
  else {
    session = createSession(data, m => scope.postMessage(m), () => performance.now())
    work()
  }
}
