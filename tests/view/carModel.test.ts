import { Box3, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { CROSSOVER } from '../../src/core/cars'
import { createCar } from '../../src/core/vehicle'
import { createCarModel } from '../../src/view/carModel'

it('is as long and wide as the car that crashes into things', () => {
  const model = createCarModel(CROSSOVER, '#ffc72c')
  model.update(createCar({ x: 0, y: 0, z: 0, heading: 0 }), 0, 0.02)
  const size = new Box3().setFromObject(model.object).getSize(new Vector3())
  expect(Math.abs(size.z - CROSSOVER.length)).toBeLessThan(0.15)
  // The mirrors stick out a little.
  expect(size.x - CROSSOVER.width).toBeGreaterThan(-0.05)
  expect(size.x - CROSSOVER.width).toBeLessThan(0.35)
  expect(Math.abs(size.y - CROSSOVER.height)).toBeLessThan(0.1)
})
