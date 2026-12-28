import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { bridge, roadEnd, roadHeight } from './bridgeLayout'

// Traffic is decorative. Each lane uses one speed and fixed spacing. Sampling
// simulation time rather than accumulating dt keeps pause and replay in sync.
export function trafficPose(i: number, time: number) {
  const sign = i % 2 ? -1 : 1
  const distance = (time * (sign > 0 ? 13.5 : 11.8) + 35 + (i % 2) * 18 + Math.floor(i / 2) * 100) % 400
  const offset = (distance - 200) * sign
  const grade = Math.atan2(roadHeight(offset + 1.55 * sign) - roadHeight(offset - 1.55 * sign), 3.1)
  return {
    x: bridge.x + offset,
    y: roadHeight(offset) + 0.15,
    z: bridge.z + sign * bridge.laneOffset,
    sign,
    grade,
    scale: T.MathUtils.smoothstep(200 - Math.abs(offset), 0, 200 - roadEnd),
  }
}

export function carGeometry() {
  const parts: T.BufferGeometry[] = []
  function part(x: number, y: number, z: number, w: number, h: number, d: number, ink: number) {
    const g = new T.BoxGeometry(w, h, d).translate(x, y, z)
    const rgb = new Float32Array(g.attributes.position.count * 3)
    const color = new T.Color(ink)
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    parts.push(g)
  }
  part(0, 0.64, 0, 4.7, 0.73, 1.96, 0xe4e1d8)
  part(-0.23, 1.26, 0, 2.88, 0.65, 1.86, 0x243b4b)
  part(-0.23, 1.62, 0, 2.73, 0.14, 1.88, 0xe7ebed)
  part(0, 0.33, 0, 4.77, 0.16, 2, 0x22303a)
  for (const z of [-0.78, 0.78]) {
    part(2.36, 0.82, z, 0.06, 0.24, 0.35, 0xfffbd7)
    part(-2.36, 0.8, z, 0.06, 0.27, 0.39, 0xf43823)
    for (const x of [-1.52, 1.52]) part(x, 0.35, z, 0.68, 0.7, 0.53, 0x202126)
  }
  const geo = mergeGeometries(parts, false)!
  parts.forEach((p) => p.dispose())
  return geo
}

export function bridgeTraffic() {
  const cars = new T.InstancedMesh(carGeometry(), new T.MeshLambertMaterial({ vertexColors: true }), 8)
  const tints = [0xd75533, 0xd4e7ef, 0x86a8b7, 0xf2bc5d, 0x8c9ea4, 0xbfb8b1, 0xe4e5e3, 0x4c879e]
  tints.forEach((v, i) => cars.setColorAt(i, new T.Color(v)))
  cars.instanceMatrix.setUsage(T.DynamicDrawUsage)
  cars.boundingSphere = new T.Sphere(new T.Vector3(bridge.x, bridge.deckY, bridge.z), 205)
  const pose = new T.Object3D()
  function update(time: number, viewerZ: number, night: boolean) {
    cars.visible = !night && Math.abs(viewerZ - bridge.z) < 2300
    if (!cars.visible) return
    for (let i = 0; i < cars.count; i++) {
      const p = trafficPose(i, time)
      pose.position.set(p.x, p.y, p.z)
      pose.rotation.set(0, p.sign > 0 ? 0 : Math.PI, p.grade, 'YXZ')
      pose.scale.setScalar(p.scale)
      pose.updateMatrix()
      cars.setMatrixAt(i, pose.matrix)
    }
    cars.instanceMatrix.needsUpdate = true
  }
  return { cars, update }
}
