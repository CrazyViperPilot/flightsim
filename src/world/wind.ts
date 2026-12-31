import * as T from 'three'
import { elevation } from './germany'
import { surfaceLayer } from './reflection'
import { hash } from './height'
import { model } from './model'
import { landClass } from './regionalCover'
import farms from './windFarms.json'

// WRI farm centres in projected metres, followed by installed MW. Layouts
// are schematic. Use the same candidate order even when two sites overlap.
export function turbineSites(cover: Uint8Array, heights: Uint16Array) {
  const sites: { x: number; z: number; y: number; scale: number; yaw: number; phase: number }[] = []
  for (const [east, south, mw] of farms) {
    const sea = landClass(cover, east, south) === 3
    const count = Math.ceil(mw / (sea ? 6 : 4))
    const columns = Math.ceil(Math.sqrt(count))
    const spacing = sea ? 810 : 490
    const yaw = -0.82 + 0.28 * hash(east, south)
    for (let i = 0; i < count; i++) {
      const u = ((i % columns) - (columns - 1) / 2 + (hash(east, i) - 0.5) * 0.24) * spacing
      const v = (Math.floor(i / columns) - (columns - 1) / 2 + (hash(i, south) - 0.5) * 0.24) * spacing
      const x = Math.round(east + u * 0.96 - v * 0.28),
        z = Math.round(south + u * 0.28 + v * 0.96)
      const y = elevation(heights, x, z)
      if (landClass(cover, x, z) !== (sea ? 3 : 0) || (sea ? y > 0 : y < 1)) continue
      if (sites.some((s) => (x - s.x) ** 2 + (z - s.z) ** 2 < 340 ** 2)) continue
      sites.push({
        x,
        z,
        y,
        scale: sea ? 1.18 : 0.91 + 0.14 * hash(east, south),
        yaw,
        phase: hash(x, z) * Math.PI * 2,
      })
    }
  }
  return sites
}

// Metres above the tower foot. Nacelle and rotor axis point along local +Z.
function turbine() {
  const tower = model(),
    rotor = model()
  const white = 0xe6e9e6,
    red = 0xd53529
  tower.part(new T.CylinderGeometry(2.2, 4.4, 116, 12).translate(0, 53, 0), white)
  tower.part(new T.CylinderGeometry(3.64, 3.8, 6, 12).translate(0, 34, 0), red)
  tower.part(new T.CylinderGeometry(5, 5, 8, 12).translate(0, 2, 0), 0xa4a8a2)
  tower.box(0, 111, -1, 6.6, 6.2, 15, white)
  tower.box(0, 111, -5, 6.75, 2, 7, red)
  rotor.part(new T.SphereGeometry(3.6, 12, 8), white)
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3
    for (const [a, b, r1, r2, color] of [
      [2, 14, 1.3, 2.85, white],
      [14, 45, 2.85, 1.5, white],
      [45, 51, 1.5, 1.1, red],
      [51, 56, 1.1, 0.85, white],
      [56, 61, 0.85, 0.35, red],
    ]) {
      const blade = new T.CylinderGeometry(r2, r1, b - a, 7, 1, true).scale(1, 1, 0.36)
      rotor.part(blade.translate(0, (a + b) / 2, 0).rotateZ(angle), color)
    }
  }
  return [tower.finish(), rotor.finish()]
}

export function windFarms(parent: T.Object3D, cover: Uint8Array, heights: Uint16Array) {
  const sites = turbineSites(cover, heights)
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  const [towers, rotors] = turbine().map((geo) => new T.InstancedMesh(geo, material, sites.length))
  const positions = new T.Float32BufferAttribute(new Float32Array(3 * sites.length), 3)
  const beacons = new T.Points(
    new T.BufferGeometry().setAttribute('position', positions),
    new T.PointsMaterial({ color: 0xff3120, size: 2.5, sizeAttenuation: false }),
  )
  parent.add(towers, rotors, beacons)
  const waterBounds = new T.Box3()
  for (const part of [towers, rotors, beacons]) part.layers.enable(surfaceLayer)
  const pose = new T.Object3D()
  let visible: typeof sites = []
  function refresh(east: number, south: number) {
    waterBounds.makeEmpty()
    visible = sites.filter((s) => Math.hypot(s.x - east, s.z - south) < 16200)
    towers.count = rotors.count = visible.length
    towers.visible = rotors.visible = visible.length > 0
    visible.forEach(({ x, y, z, scale, yaw }, i) => {
      pose.position.set(x - east, y, z - south)
      if (y === 0) waterBounds.expandByPoint(pose.position)
      pose.rotation.set(0, yaw, 0)
      pose.scale.setScalar(scale)
      pose.updateMatrix()
      towers.setMatrixAt(i, pose.matrix)
      positions.setXYZ(i, x - east, y + 115 * scale, z - south)
    })
    towers.instanceMatrix.needsUpdate = positions.needsUpdate = true
    beacons.geometry.setDrawRange(0, visible.length)
    towers.boundingSphere =
      rotors.boundingSphere =
      beacons.geometry.boundingSphere =
        new T.Sphere(new T.Vector3(), 17000)
  }
  function update(seconds: number, lit: boolean) {
    beacons.visible = lit && !!visible.length && seconds % 2 < 0.68
    visible.forEach(({ scale, yaw, phase }, i) => {
      towers.getMatrixAt(i, pose.matrix)
      pose.position.setFromMatrixPosition(pose.matrix)
      pose.position.y += 111 * scale
      pose.position.x += 8 * scale * Math.sin(yaw)
      pose.position.z += 8 * scale * Math.cos(yaw)
      pose.scale.setScalar(scale)
      pose.rotation.set(0, yaw, phase - (seconds * 1.05) / scale, 'YXZ')
      pose.updateMatrix()
      rotors.setMatrixAt(i, pose.matrix)
    })
    if (visible.length) rotors.instanceMatrix.needsUpdate = true
  }
  function shadows(stamp: (x: number, z: number, radius: number) => void) {
    for (const s of visible) {
      if (!s.y) continue
      for (let h = 0; h < 112; h += 4) stamp(s.x + h * s.scale * 0.92, s.z + h * s.scale * 0.77, 8)
    }
  }
  return { refresh, update, shadows, waterBounds }
}
