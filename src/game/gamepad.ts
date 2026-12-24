import type { RawInput } from '../core/controls'
import type { Press } from './keyboard'

const DEAD_ZONE = 0.12
// Where the standard layout has its buttons, with the names of an Xbox pad.
const A = 0, LEFT_TRIGGER = 6, RIGHT_TRIGGER = 7, PAD_LEFT = 14, PAD_RIGHT = 15
const PRESSED: [button: number, press: Press][] = [[1, 'reset'], [2, 'view'], [3, 'swap'], [9, 'pause']]

/** `read` is `navigator.getGamepads`. Browsers have no events for its buttons, so `poll` has to be called for every picture. */
export function createGamepad(read: () => (Gamepad | null)[]) {
  let listener: ((key: Press) => void) | null = null
  let before = new Set<Press>()
  return {
    poll(): RawInput {
      const pad = read().find(p => p?.connected && p.mapping === 'standard')
      const held = (i: number) => pad?.buttons[i]?.pressed ?? false
      const now = new Set(PRESSED.filter(([i]) => held(i)).map(([, press]) => press))
      const fresh = [...now].filter(press => !before.has(press))
      before = now
      fresh.forEach(press => listener?.(press))

      const raw: RawInput = { left: held(PAD_LEFT), right: held(PAD_RIGHT), up: false, down: false, handbrake: held(A) }
      const stick = {
        steer: outside(pad?.axes[0] ?? 0), throttle: outside(pad?.buttons[RIGHT_TRIGGER]?.value ?? 0),
        brake: outside(pad?.buttons[LEFT_TRIGGER]?.value ?? 0)
      }
      return stick.steer || stick.throttle || stick.brake ? { ...raw, stick } : raw
    },
    onPress(fn: (key: Press) => void) { listener = fn }
  }
}

/** Nothing in the dead zone, and from there on gradually up to everything. */
const outside = (n: number) => Math.sign(n) * Math.max(0, Math.abs(n) - DEAD_ZONE) / (1 - DEAD_ZONE)
