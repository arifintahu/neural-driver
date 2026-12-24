import { expect, it } from 'vitest'
import { DEFAULT_SENSORS } from '../../src/core/sensors'
import { bestKey, FIRST_CHOICE, readChoice, setupOf, withRoute, type Choice } from '../../src/game/choice'

const sensors = { ...DEFAULT_SENSORS, radar: false, close: true }

it('a choice from phase 3 still loads, with the default sensors', () => {
  const { car, route } = FIRST_CHOICE
  expect(readChoice({ car, route })).toEqual({ car, route, sensors: DEFAULT_SENSORS })
  expect(readChoice({ car, route, sensors: { lidar: 1 } })!.sensors).toEqual(DEFAULT_SENSORS)
})

it('reads the chosen sensors, and nothing that is broken', () => {
  const choice: Choice = { ...FIRST_CHOICE, sensors }
  expect(readChoice(choice)).toEqual(choice)
  for (const broken of [null, 'coast', {}, { ...choice, car: 'bus' }, { ...choice, route: { type: 'moon' } }]) {
    expect(readChoice(broken)).toBeNull()
  }
})

it('picking the forest drops slow cars', () => {
  const slow = withRoute(FIRST_CHOICE, { obstacles: 'traffic' })
  expect(slow.route.obstacles).toBe('traffic')
  expect(withRoute(slow, { type: 'snow' }).route).toMatchObject({ type: 'snow', obstacles: 'traffic' })
  expect(withRoute(slow, { type: 'forest' }).route).toMatchObject({ type: 'forest', obstacles: 'some' })
  expect(withRoute(FIRST_CHOICE, { type: 'forest' }).route.obstacles).toBe('some')
})

it('the best time does not depend on sensors', () => {
  const other: Choice = { ...FIRST_CHOICE, sensors }
  expect(bestKey(other)).toBe(bestKey(FIRST_CHOICE))
})

it('practice uses the chosen sensors', () => {
  expect(setupOf({ ...FIRST_CHOICE, sensors }).sensors).toEqual(sensors)
})
