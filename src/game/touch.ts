// The round buttons on a phone. Each finger holds one button until it lifts.

import type { RawInput } from '../core/controls'

export type TouchButton = 'left' | 'right' | 'up' | 'down' | 'handbrake'
export type Touch = {
  press(id: number, button: TouchButton): void
  release(id: number): void
  raw(): RawInput
  releaseAll(): void
}

export function createTouch(): Touch {
  const fingers = new Map<number, TouchButton>()
  return {
    press(id, button) { fingers.set(id, button) },
    release(id) { fingers.delete(id) },
    raw() {
      const raw: RawInput = { left: false, right: false, up: false, down: false, handbrake: false }
      for (const button of fingers.values()) raw[button] = true
      return raw
    },
    releaseAll() { fingers.clear() }
  }
}
