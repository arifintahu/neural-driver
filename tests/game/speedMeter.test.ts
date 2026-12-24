import { expect, it } from 'vitest'
import { createSpeedMeter } from '../../src/game/speedMeter'

const frames = (meter: ReturnType<typeof createSpeedMeter>, n: number, ms: number) => {
  for (let k = 0; k < n; k++) meter.frame(ms)
}

it('has nothing to show before the first frame', () => {
  expect(createSpeedMeter().read()).toEqual({ fps: 0, slowest: 0 })
})

it('60 even frames read as 60', () => {
  const meter = createSpeedMeter()
  frames(meter, 60, 1000 / 60)
  expect(meter.read().fps).toBeCloseTo(60)
  expect(meter.read().slowest).toBeCloseTo(16.7, 1)
})

it('one slow frame shows up as the slowest', () => {
  const meter = createSpeedMeter()
  frames(meter, 30, 16)
  meter.frame(90)
  frames(meter, 30, 16)
  expect(meter.read().slowest).toBe(90)
  expect(meter.read().fps).toBeLessThan(60)
})

it('frames older than 3 s are forgotten', () => {
  const meter = createSpeedMeter()
  meter.frame(500)
  frames(meter, 100, 20)
  expect(meter.read().slowest).toBe(500)
  frames(meter, 60, 20)
  expect(meter.read()).toEqual({ fps: 50, slowest: 20 })
})
