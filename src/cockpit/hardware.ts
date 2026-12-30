import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Geometry in metres relative to each lever pivot. Transforms place the
 * parts in pilot coordinates. One draw call per independently updated bank. */
export function hardware(root: T.Group) {
  // The moving parts share a single draw call. Recalculate their vertices only
  // on a setting change. Always rotate from the original geometry.
  const pieces: T.BufferGeometry[] = []
  const movers: { start: number; count: number; transform: () => T.Matrix4 }[] = []
  let cursor = 0
  function moving(geo: T.BufferGeometry, color: number, transform: () => T.Matrix4) {
    const g = geo.index ? geo.toNonIndexed() : geo,
      count = g.attributes.position.count
    const rgb = new Float32Array(count * 3)
    const ink = new T.Color(color)
    for (let i = 0; i < count; i++) ink.toArray(rgb, i * 3)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    movers.push({ start: cursor, count, transform })
    cursor += count
    pieces.push(g)
  }
  function build(name: string) {
    const base = mergeGeometries(pieces),
      geo = base.clone()
    const material = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.28, roughness: 0.58 })
    const movingParts = new T.Mesh(geo, material)
    movingParts.name = name
    root.add(movingParts)
    const v = new T.Vector3()
    return function refresh(night: boolean) {
      for (const { start, count, transform } of movers) {
        const matrix = transform()
        for (let j = start; j < start + count; j++) {
          v.fromBufferAttribute(base.attributes.position, j).applyMatrix4(matrix)
          geo.attributes.position.setXYZ(j, v.x, v.y, v.z)
          v.fromBufferAttribute(base.attributes.normal, j).transformDirection(matrix)
          geo.attributes.normal.setXYZ(j, v.x, v.y, v.z)
        }
      }
      geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true
      geo.computeBoundingSphere()
      material.emissive.setHex(night ? 0x26190e : 0)
    }
  }
  return { moving, build }
}
