// Everything the player can drive with: keys, the buttons on a phone and a gamepad.

import type { RawInput } from '../core/controls'
import { createGamepad } from './gamepad'
import { createKeyboard, type Keyboard } from './keyboard'
import { createTouch, type Touch } from './touch'

export type Used = 'keys' | 'touch' | 'gamepad'
export type Controls = Keyboard & {
  touch: Touch
  /** Reads the gamepad. For every picture, also while paused, because its Start button ends the pause. */
  poll(): void
  lastUsed(): Used
  /** Called when `lastUsed` changes. */
  onUsed(fn: () => void): void
}

export function createControls(target: EventTarget, readPads: () => (Gamepad | null)[], phone: boolean): Controls {
  const keyboard = createKeyboard(target), touch = createTouch(), gamepad = createGamepad(readPads)
  let pad: RawInput = gamepad.poll(), used: Used = phone ? 'touch' : 'keys', listener: (() => void) | null = null

  const use = (next: Used) => {
    if (used === next) return
    used = next
    // The buttons disappear, and then nobody notices that a finger lifts.
    if (used !== 'touch') touch.releaseAll()
    listener?.()
  }
  const onKey = () => use('keys')
  const onPointer = (event: Event) => { if ((event as PointerEvent).pointerType === 'touch') use('touch') }
  const letGo = ['blur', 'orientationchange']
  target.addEventListener('keydown', onKey)
  target.addEventListener('pointerdown', onPointer)
  letGo.forEach(type => target.addEventListener(type, touch.releaseAll))

  return {
    touch,
    poll() {
      pad = gamepad.poll()
      if (Object.values(pad).some(Boolean)) use('gamepad')
    },
    raw() {
      const a = keyboard.raw(), b = touch.raw()
      return {
        ...pad,
        left: a.left || b.left || pad.left, right: a.right || b.right || pad.right,
        up: a.up || b.up, down: a.down || b.down, handbrake: a.handbrake || b.handbrake || pad.handbrake
      }
    },
    lastUsed: () => used,
    onUsed(fn) { listener = fn },
    onPress(fn) {
      keyboard.onPress(fn)
      gamepad.onPress(fn)
    },
    releaseAll() {
      keyboard.releaseAll()
      touch.releaseAll()
    },
    dispose() {
      keyboard.dispose()
      target.removeEventListener('keydown', onKey)
      target.removeEventListener('pointerdown', onPointer)
      letGo.forEach(type => target.removeEventListener(type, touch.releaseAll))
      listener = null
    }
  }
}
