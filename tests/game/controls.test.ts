import { expect, it, vi } from 'vitest'
import { createControls } from '../../src/game/controls'

const key = (code: string) => Object.assign(new Event('keydown', { cancelable: true }), { code })
const finger = (pointerType: string) => Object.assign(new Event('pointerdown'), { pointerType })
const pad = (throttle: number) => ({
  connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
  buttons: Array.from({ length: 17 }, (_, i) => ({ value: i === 7 ? throttle : 0, pressed: false }))
}) as unknown as Gamepad

it('puts keys, touch and gamepad together', () => {
  const t = new EventTarget(), controls = createControls(t, () => [pad(1)], false)
  t.dispatchEvent(key('ArrowLeft'))
  controls.poll()
  controls.touch.press(1, 'down')
  expect(controls.raw()).toEqual({
    left: true, right: false, up: false, down: true, handbrake: false, stick: { steer: 0, throttle: 1, brake: 0 }
  })
})

it('every touch button reaches the car', () => {
  for (const button of ['left', 'right', 'up', 'down', 'handbrake'] as const) {
    const controls = createControls(new EventTarget(), () => [], true)
    controls.touch.press(1, button)
    expect(controls.raw()[button], button).toBe(true)
  }
})

it('has no stick when nothing is moved', () => {
  const controls = createControls(new EventTarget(), () => [pad(0)], false)
  controls.poll()
  expect('stick' in controls.raw()).toBe(false)
})

it('knows what was used last, and says so when it changes', () => {
  let throttle = 0
  const t = new EventTarget(), controls = createControls(t, () => [pad(throttle)], false), changed = vi.fn()
  controls.onUsed(changed)
  expect(controls.lastUsed()).toBe('keys')
  t.dispatchEvent(finger('mouse'))
  expect(controls.lastUsed()).toBe('keys')
  t.dispatchEvent(finger('touch'))
  t.dispatchEvent(finger('touch'))
  expect(controls.lastUsed()).toBe('touch')
  expect(changed).toHaveBeenCalledTimes(1)
  throttle = 1
  controls.poll()
  expect(controls.lastUsed()).toBe('gamepad')
  t.dispatchEvent(key('KeyW'))
  expect(controls.lastUsed()).toBe('keys')
})

it('starts with touch on a phone', () => {
  expect(createControls(new EventTarget(), () => [], true).lastUsed()).toBe('touch')
})

it('lets go of the touch buttons when the window loses focus or the phone is turned', () => {
  for (const type of ['blur', 'orientationchange']) {
    const t = new EventTarget(), controls = createControls(t, () => [], true)
    controls.touch.press(1, 'up')
    t.dispatchEvent(new Event(type))
    expect(controls.raw().up).toBe(false)
  }
})

it('lets go of the touch buttons when they disappear, because a key or the gamepad was used', () => {
  let throttle = 0
  const t = new EventTarget(), controls = createControls(t, () => [pad(throttle)], true)
  controls.touch.press(1, 'up')
  t.dispatchEvent(key('KeyM'))
  expect(controls.raw().up).toBe(false)
  t.dispatchEvent(finger('touch'))
  controls.touch.press(2, 'left')
  throttle = 1
  controls.poll()
  expect(controls.raw().left).toBe(false)
})

it('keeps the first finger that brings the touch buttons back', () => {
  const t = new EventTarget(), controls = createControls(t, () => [], false)
  controls.touch.press(1, 'up')
  t.dispatchEvent(finger('touch'))
  expect(controls.raw().up).toBe(true)
})
