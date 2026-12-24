import { expect, it } from 'vitest'
import { createTouch } from '../../src/game/touch'

const NOTHING = { left: false, right: false, up: false, down: false, handbrake: false }

it('two fingers press two buttons, and lifting one keeps the other', () => {
  const touch = createTouch()
  touch.press(1, 'left')
  touch.press(2, 'up')
  expect(touch.raw()).toEqual({ ...NOTHING, left: true, up: true })
  touch.release(1)
  expect(touch.raw()).toEqual({ ...NOTHING, up: true })
})

it('the handbrake works together with steering', () => {
  const touch = createTouch()
  touch.press(1, 'right')
  touch.press(2, 'handbrake')
  expect(touch.raw()).toEqual({ ...NOTHING, right: true, handbrake: true })
})

it('the same button under two fingers stays pressed until both lift', () => {
  const touch = createTouch()
  touch.press(1, 'up')
  touch.press(2, 'up')
  touch.release(1)
  expect(touch.raw().up).toBe(true)
  touch.release(2)
  expect(touch.raw()).toEqual(NOTHING)
})

it('releaseAll lets go of everything, also when a finger lifts later', () => {
  const touch = createTouch()
  touch.press(1, 'left')
  touch.press(2, 'down')
  touch.releaseAll()
  touch.release(1)
  expect(touch.raw()).toEqual(NOTHING)
})
