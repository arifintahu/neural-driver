import { expect, it, vi } from 'vitest'
import { createKeyboard } from '../../src/game/keyboard'

const key = (type: 'keydown' | 'keyup', code: string, over: object = {}) =>
  Object.assign(new Event(type, { cancelable: true }), { code, repeat: false, ctrlKey: false, altKey: false, metaKey: false, ...over })

it('reads arrows, WASD and space', () => {
  const t = new EventTarget(), kb = createKeyboard(t)
  for (const code of ['ArrowUp', 'KeyA', 'Space']) t.dispatchEvent(key('keydown', code))
  expect(kb.raw()).toEqual({ left: true, right: false, up: true, down: false, handbrake: true })
  t.dispatchEvent(key('keyup', 'ArrowUp'))
  expect(kb.raw().up).toBe(false)
})

it('keeps driving when one of two keys for the same action is released', () => {
  const t = new EventTarget(), kb = createKeyboard(t)
  t.dispatchEvent(key('keydown', 'ArrowUp'))
  t.dispatchEvent(key('keydown', 'KeyW'))
  t.dispatchEvent(key('keyup', 'KeyW'))
  expect(kb.raw().up).toBe(true)
})

it('releases every key when the window loses focus', () => {
  const t = new EventTarget(), kb = createKeyboard(t)
  t.dispatchEvent(key('keydown', 'ArrowUp'))
  t.dispatchEvent(new Event('blur'))
  expect(kb.raw()).toEqual({ left: false, right: false, up: false, down: false, handbrake: false })
})

it('reports reset, pause, swap and view once per press', () => {
  const t = new EventTarget(), kb = createKeyboard(t), fn = vi.fn()
  kb.onPress(fn)
  t.dispatchEvent(key('keydown', 'KeyR'))
  t.dispatchEvent(key('keydown', 'KeyR', { repeat: true }))
  t.dispatchEvent(key('keydown', 'Escape'))
  t.dispatchEvent(key('keydown', 'KeyT'))
  t.dispatchEvent(key('keydown', 'KeyT', { repeat: true }))
  t.dispatchEvent(key('keydown', 'KeyC'))
  expect(fn.mock.calls).toEqual([['reset'], ['pause'], ['swap'], ['view']])
})

it('leaves browser shortcuts and typing alone', () => {
  const t = new EventTarget(), kb = createKeyboard(t), fn = vi.fn()
  kb.onPress(fn)
  t.dispatchEvent(key('keydown', 'KeyR', { ctrlKey: true }))
  expect(fn).not.toHaveBeenCalled()
  const field = Object.assign(new EventTarget(), { tagName: 'INPUT' }), typing = createKeyboard(field)
  field.dispatchEvent(key('keydown', 'KeyW'))
  expect(typing.raw().up).toBe(false)
  const button = Object.assign(new EventTarget(), { tagName: 'BUTTON' })
  createKeyboard(button)
  const space = key('keydown', 'Space')
  button.dispatchEvent(space)
  expect(space.defaultPrevented).toBe(false)
})

it('stops page scrolling and removes its listeners', () => {
  const t = new EventTarget(), kb = createKeyboard(t)
  const down = key('keydown', 'ArrowDown')
  t.dispatchEvent(down)
  expect(down.defaultPrevented).toBe(true)
  kb.dispose()
  t.dispatchEvent(key('keydown', 'ArrowUp'))
  expect(kb.raw().up).toBe(false)
})

it('does not press a button with a Space that was already held for the handbrake', () => {
  const button = Object.assign(new EventTarget(), { tagName: 'BUTTON' })
  createKeyboard(button)
  const held = key('keydown', 'Space', { repeat: true })
  button.dispatchEvent(held)
  expect(held.defaultPrevented).toBe(true)
})
