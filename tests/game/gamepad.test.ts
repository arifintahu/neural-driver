import { expect, it, vi } from 'vitest'
import { createGamepad } from '../../src/game/gamepad'

const NOTHING = { left: false, right: false, up: false, down: false, handbrake: false }
const START = 9

/** A pad in the standard layout: the stick's position and how far each button is pressed. */
const pad = (steer = 0, pressed: Record<number, number> = {}, mapping = 'standard') => ({
  connected: true, mapping, axes: [steer, 0, 0, 0],
  buttons: Array.from({ length: 17 }, (_, i) => ({ value: pressed[i] ?? 0, pressed: (pressed[i] ?? 0) > 0.5 }))
}) as unknown as Gamepad

const poll = (p: Gamepad | null) => createGamepad(() => [null, p]).poll()

it('the dead zone gives no input, so a drive does not start by itself', () => {
  const raw = poll(pad(0.1, { 6: 0.03, 7: 0.04 }))
  expect(raw).toEqual(NOTHING)
  expect('stick' in raw).toBe(false)
})

it('reads the stick, the triggers and the handbrake', () => {
  const { steer, throttle, brake } = poll(pad(-1, { 7: 0.56 })).stick!
  expect([steer, brake]).toEqual([-1, 0])
  expect(throttle).toBeCloseTo(0.5)
  expect(poll(pad(0, { 6: 1 })).stick).toMatchObject({ throttle: 0, brake: 1 })
  expect(poll(pad(0, { 0: 1 }))).toEqual({ ...NOTHING, handbrake: true })
  // Just outside of the dead zone the car turns only a little.
  expect(poll(pad(0.14)).stick!.steer).toBeLessThan(0.05)
})

it('steers with the d-pad', () => {
  expect(poll(pad(0, { 14: 1 }))).toEqual({ ...NOTHING, left: true })
  expect(poll(pad(0, { 15: 1 }))).toEqual({ ...NOTHING, right: true })
})

it('Start pauses once while it is held', () => {
  let now = pad()
  const gamepad = createGamepad(() => [now]), fn = vi.fn()
  gamepad.onPress(fn)
  gamepad.poll()
  now = pad(0, { [START]: 1 })
  gamepad.poll()
  gamepad.poll()
  expect(fn.mock.calls).toEqual([['pause']])
  now = pad()
  gamepad.poll()
  now = pad(0, { 1: 1, 2: 1, 3: 1 })
  gamepad.poll()
  expect(fn.mock.calls).toEqual([['pause'], ['reset'], ['view'], ['swap']])
})

it('a pad that is unplugged lets go', () => {
  let pads: (Gamepad | null)[] = [pad(1, { 7: 1 })]
  const gamepad = createGamepad(() => pads)
  expect(gamepad.poll().stick).toBeDefined()
  pads = [null]
  expect(gamepad.poll()).toEqual(NOTHING)
})

it('ignores a pad with another layout, whose buttons could mean anything', () => {
  expect(poll(pad(1, { 7: 1 }, ''))).toEqual(NOTHING)
})
