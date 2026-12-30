import * as T from 'three'
import { it, expect } from 'vitest'
import { districtDetails } from '../src/world/districtDetails'

function street() {
  const blocks = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 10)
  const pose = new T.Object3D()
  for (let i = 0; i < 10; i++) {
    pose.position.set(i * 100, 50, 0)
    pose.rotation.y = -0.42
    pose.scale.set(84, 32, 20)
    pose.updateMatrix()
    blocks.setMatrixAt(i, pose.matrix)
    blocks.setColorAt(i, new T.Color(i % 2 ? 0x864637 : 0x838388))
  }
  return blocks
}
it('pins balconies and roof fittings to their rotated wing across nearby cell changes', () => {
  const { mesh, update } = districtDetails()
  const blocks = street()
  function parts(x: number) {
    update(blocks, x, 180, 0, [])
    const list: string[] = []
    const matrix = new T.Matrix4(),
      local = new T.Matrix4(),
      point = new T.Vector3()
    blocks.getMatrixAt(1, local)
    local.invert()
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      point.setFromMatrixPosition(matrix).applyMatrix4(local)
      if (Math.abs(point.x) > 0.5 || Math.abs(point.z) > 0.7) continue
      if (point.y < 0.5) expect(point.z).toBeLessThan(-0.5)
      list.push(matrix.elements.join(','))
    }
    return list.sort()
  }
  const left = parts(49)
  expect(left.length).toBeGreaterThan(2)
  expect(parts(51)).toEqual(left)
  update(blocks, 0, 1200, 0, [])
  expect(mesh.count).toBe(0)
  expect(parts(49)).toEqual(left)
})
it('uses the flat rooftop and kerb heights and rebuilds on changing district', () => {
  const { mesh, update } = districtDetails()
  const blocks = street()
  blocks.count = 1
  update(blocks, 0, 100, 0, [{ x: 5, y: 37, z: 4, angle: 0.42 }])
  expect(mesh.count).toBe(7)
  const m = new T.Matrix4()
  mesh.getMatrixAt(0, m)
  expect(m.elements[13]).toBeCloseTo(66.85)
  mesh.getMatrixAt(3, m)
  expect(m.elements[13]).toBeCloseTo(37.15)
  update(street(), 0, 100, 0, [])
  expect(mesh.count).toBeGreaterThan(7)
})
