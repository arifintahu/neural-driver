// Small helpers for things built from coloured blocks.

import * as THREE from 'three'

export type Spot = { x: number; y: number; z: number; heading: number }

/** The same thing in many places, drawn at once. Local z points along `heading`, and right is -x. */
export function instances(
  geometry: THREE.BufferGeometry, material: THREE.Material, at: Spot[], size?: (k: number) => [number, number, number]
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, at.length), dummy = new THREE.Object3D()
  at.forEach((p, k) => {
    dummy.position.set(p.x, p.y, p.z)
    dummy.rotation.y = p.heading
    if (size) dummy.scale.set(...size(k))
    dummy.updateMatrix()
    mesh.setMatrixAt(k, dummy.matrix)
  })
  mesh.castShadow = mesh.receiveShadow = true
  mesh.computeBoundingSphere()
  return mesh
}

export function coloured(g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex)
  flat.deleteAttribute('uv')
  const colours = new Float32Array(flat.attributes.position.count * 3)
  for (let i = 0; i < colours.length; i += 3) c.toArray(colours, i)
  flat.setAttribute('color', new THREE.BufferAttribute(colours, 3))
  return flat
}

export const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number) =>
  coloured(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex)
