import * as T from 'three'
import { hash } from './height'

// One reusable batch for the closest district. All coordinates in metres
// relative to the landmark, including the translated block foundations.
export type ParkingSpace = { x: number; y: number; z: number; angle: number }
const paint = [0x434956, 0x939998, 0xe6e5dc, 0x465564, 0x973b31, 0x232531]
const capacity = 6000
export function districtDetails() {
  const geo = new T.BoxGeometry()
  const retreat = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
  geo.setAttribute('retreat', retreat)
  const material = new T.MeshLambertMaterial()
  material.onBeforeCompile = (shader) => {
    // At range retract each part into the supporting wall or roof. Rebuild
    // the batch only after the outer ring has completely disappeared.
    shader.vertexShader =
      'attribute vec3 retreat;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       vec3 anchor=instanceMatrix[3].xyz+mat3(instanceMatrix)*retreat;
       float rangeM=length((modelViewMatrix*vec4(anchor,1.)).xyz);
       float fade=smoothstep(305.,440.,rangeM);
       transformed=mix(transformed,retreat,fade);`,
      )
  }
  const mesh = new T.InstancedMesh(geo, material, capacity)
  mesh.name = 'City balconies and roof fittings'
  mesh.count = 0
  const pose = new T.Object3D()
  const color = new T.Color()
  const block = new T.Matrix4()
  const origin = new T.Vector3(),
    scale = new T.Vector3()
  let prevX = Infinity,
    prevY = Infinity,
    prevZ = Infinity
  let sourceId = -1
  const nearby: number[] = []

  // Local X follows the ridge. The outside of every perimeter wing faces
  // -Z. A horizontal or vertical retreat is expressed in unit-box space.
  function part(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: number,
    down: number,
    back = 0,
  ) {
    if (mesh.count === capacity) return
    pose.position.set(x, y, z).applyQuaternion(pose.quaternion).add(origin)
    pose.scale.set(w, h, d)
    pose.updateMatrix()
    mesh.setMatrixAt(mesh.count, pose.matrix)
    mesh.setColorAt(mesh.count, color.setHex(tint))
    retreat.setXYZ(mesh.count++, 0, -down / h, back / d)
  }
  function update(
    blocks: T.InstancedMesh,
    x: number,
    altitude: number,
    z: number,
    parking: ParkingSpace[],
  ) {
    const cx = Math.round(x / 100) * 100,
      cy = Math.round(altitude / 100) * 100,
      cz = Math.round(z / 100) * 100
    if (sourceId === blocks.id && prevX === cx && prevY === cy && prevZ === cz) return
    sourceId = blocks.id
    prevX = cx
    prevY = cy
    prevZ = cz
    mesh.count = 0
    const m = blocks.instanceMatrix.array
    function distanceSq(i: number) {
      const k = i * 16
      return (m[k + 12] - cx) ** 2 + (m[k + 13] - cy) ** 2 + (m[k + 14] - cz) ** 2
    }
    // Cell half-diagonal 87 m + up to 60 m from block centre to a part.
    nearby.length = 0
    for (let i = 0; i < blocks.count; i++) if (distanceSq(i) < 590 ** 2) nearby.push(i)
    nearby.sort((a, b) => distanceSq(a) - distanceSq(b))
    for (const i of nearby) {
      if (mesh.count + 4 > capacity) break
      blocks.getMatrixAt(i, block)
      block.decompose(origin, pose.quaternion, scale)
      blocks.getColorAt(i, color)
      const flat = color.b > color.r * 0.95
      const { x: w, y: h, z: d } = scale
      const seed = Math.floor(origin.x * 2 + origin.z)
      const top = h / 2
      if (flat) {
        const u = (hash(seed, 8) - 0.5) * w * 0.55
        part(u, top + 0.85, 0, 6, 1.8, 4, 0x87837a, 1)
        part(u, top + 1.79, 0, 6.4, 0.18, 4.4, 0xd1cdc3, 2)
        part(u + 5, top + 0.41, 0, 4.2, 0.92, 1.4, 0x535f64, 0.6)
        continue
      }
      const bays = Math.max(1, Math.round(w / 19))
      const floors = Math.max(2, Math.round((h - 10) / 3.55))
      for (let j = 0; j < bays; j++) {
        const u = w * ((j + 0.5) / bays - 0.5)
        if (mesh.count + 2 <= capacity && hash(seed, j + 31) > 0.27) {
          const y = top + 0.13 * h
          const v = hash(seed, j) > 0.5 ? 1.45 : -1.45
          part(u, y - 0.18, v, 1.58, 2.98, 1.05, 0x935948, 1.55)
          part(u, y + 1.36, v, 1.86, 0.22, 1.32, 0x464444, 3.1)
        }
        if (hash(seed, j + 13) < 0.73 || mesh.count + (floors - 1) * 4 > capacity) continue
        const tint = hash(seed, j + 58) > 0.5 ? 0x4c6262 : 0xb9ac94
        for (let f = 1; f < floors; f++) {
          const y = top - (h - 10) * (1 - f / floors)
          part(u, y, -d / 2 - 0.82, 4.9, 0.25, 1.82, 0xd2c7af, 0, 1)
          part(u, y + 0.6, -d / 2 - 1.6, 4.75, 0.99, 0.17, tint, 0, 1.8)
          for (const sign of [-1, 1])
            part(u + sign * 2.31, y + 0.6, -d / 2 - 0.8, 0.14, 0.99, 1.6, tint, 0, 1)
        }
      }
    }
    for (const slot of parking) {
      if (mesh.count + 4 > capacity) break
      if ((slot.x - cx) ** 2 + (slot.y - cy) ** 2 + (slot.z - cz) ** 2 > 530 ** 2) continue
      origin.set(slot.x, slot.y, slot.z)
      pose.rotation.set(0, -slot.angle, 0)
      const tint = paint[Math.floor(hash(slot.x, slot.z) * paint.length)]
      const length = 3.85 + 0.9 * hash(slot.z, slot.x)
      part(0, 0.15, 0, length, 0.35, 1.76, 0x212324, 0.24)
      part(0, 0.62, 0, length, 0.72, 1.88, tint, 0.71)
      part(0, 1.15, 0, length * 0.7, 0.5, 1.66, 0x26323b, 1.24)
      part(0, 1.42, 0, length * 0.57, 0.13, 1.62, tint, 1.51)
    }
    mesh.instanceMatrix.needsUpdate = retreat.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }
  return { mesh, update }
}
