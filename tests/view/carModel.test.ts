import { Box3, Mesh, Object3D, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { CARS } from '../../src/core/cars'
import { createCar } from '../../src/core/vehicle'
import { createCarModel } from '../../src/view/carModel'

describe.each(CARS)('$name', spec => {
  const model = createCarModel(spec, '#ffc72c')
  model.update(createCar({ x: 0, y: 0, z: 0, heading: 0 }), 0, 0.02)

  it('fits its spec', () => {
    const size = new Box3().setFromObject(model.object).getSize(new Vector3())
    expect(Math.abs(size.z - spec.length)).toBeLessThan(0.05)
    expect(Math.abs(size.y - spec.height)).toBeLessThan(0.05)
    // The mirrors stick out a little.
    expect(size.x - spec.width).toBeGreaterThan(-0.05)
    expect(size.x - spec.width).toBeLessThan(0.35)
  })

  it('stands on its wheels, which are at the axles', () => {
    const wheels: Object3D[] = []
    model.object.traverse(o => { if (o.name === 'wheel') wheels.push(o) })
    expect(wheels).toHaveLength(4)
    for (const wheel of wheels) {
      const box = new Box3().setFromObject(wheel), at = box.getCenter(new Vector3())
      expect(Math.abs(box.min.y)).toBeLessThan(0.01)
      expect(Math.min(Math.abs(at.z - spec.toFront), Math.abs(at.z + spec.toRear))).toBeLessThan(0.1)
      expect(Math.max(Math.abs(box.min.x), box.max.x)).toBeLessThan(spec.width / 2 + 0.03)
    }
  })

  it('has at most 40,000 triangles', () => {
    let triangles = 0
    model.object.traverse(o => {
      if (o instanceof Mesh) triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3
    })
    expect(triangles).toBeLessThanOrEqual(40000)
  })
})
