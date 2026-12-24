import { Box3, Mesh, Object3D, Raycaster, Vector3, type BufferGeometry, type Material } from 'three'
import { describe, expect, it } from 'vitest'
import { CARS } from '../../src/core/cars'
import { createCar } from '../../src/core/vehicle'
import { createCarModel } from '../../src/view/carModel'
import { cockpitView } from '../../src/view/chaseCamera'

const visible = (o: Object3D | null): boolean => !o || o.visible && visible(o.parent)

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

  it('has a free view of the road from the seat', () => {
    model.setInside(true)
    model.object.updateMatrixWorld(true)
    const { position } = cockpitView(createCar({ x: 0, y: 0, z: 0, heading: 0 }), model.eye)
    const hits = (right: number, down: number) => new Raycaster(position, new Vector3(-right, -down, 1).normalize())
      .intersectObject(model.object).filter(hit => (hit.object as Mesh<BufferGeometry, Material>).material.colorWrite && visible(hit.object))
    // The road from 12 m on, a bend to the left and to the right, and the horizon.
    for (const [right, down] of [[0, position.y / 12], [-0.3, 0.02], [0.3, 0.02], [0, 0]]) expect(hits(right, down)).toEqual([])
    expect(hits(0, 0.8).length).toBeGreaterThan(0)
    model.setInside(false)
  })

  it('has at most 40,000 triangles', () => {
    let triangles = 0
    model.object.traverse(o => {
      if (o instanceof Mesh) triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3
    })
    expect(triangles).toBeLessThanOrEqual(40000)
  })
})
