import * as T from 'three'
import { halfWidth, halfDepth, elevation } from './germany'
import { cityNames, sites } from './citySites'
import { hash } from './height'

// A byte covers four adjacent 250 m cells, from west to east. The local
// pattern is procedural, only the coarse land-use class is georeferenced.
const cell = 250,
  columns = (2 * halfWidth) / cell,
  rows = (2 * halfDepth) / cell
export const coverBytes = (columns * rows) / 4
export function landClass(data: Uint8Array, x: number, z: number) {
  const col = Math.floor((x + halfWidth) / cell),
    row = Math.floor((z + halfDepth) / cell)
  if (col < 0 || row < 0 || col >= columns || row >= rows) return 0
  const i = row * columns + col
  return (data[i >> 2] >> ((i & 3) * 2)) & 3
}

export function regionalCover(parent: T.Object3D, data: Uint8Array, heights: Uint16Array) {
  if (data.length !== coverBytes) throw Error('Deutschland · Bodenbedeckung unvollständig')
  const root = new T.Group()
  parent.add(root)
  // Move two shared meshes on whole-kilometre boundaries. The seed belongs to
  // the world cell, so crossing a boundary or replaying never moves a building.
  const radius = 18,
    instances = (radius * 2) ** 2 * 6
  const trees = new T.InstancedMesh(
    new T.ConeGeometry(1, 1, 5, 1, true),
    new T.MeshLambertMaterial({ flatShading: true }),
    instances,
  )
  const buildings = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), instances)
  root.add(trees, buildings)
  const pose = new T.Object3D(),
    color = new T.Color()
  const roofs = [0xa47158, 0xb6aba0, 0x927c6a, 0xafa290, 0x906450]
  let cx = Infinity,
    cz = Infinity
  return (x: number, z: number) => {
    const east = Math.round(x / 1000) * 1000,
      south = Math.round(z / 1000) * 1000
    root.position.set(east - x - parent.position.x, 0, south - z - parent.position.z)
    if (east === cx && south === cz) return
    cx = east
    cz = south
    const near = cityNames.filter((k) => Math.hypot(sites[k].x - cx, sites[k].z - cz) < 8000)
    let forest = 0,
      homes = 0
    for (let j = -radius; j < radius; j++)
      for (let i = -radius; i < radius; i++) {
        if ((i + 0.5) ** 2 + (j + 0.5) ** 2 > radius ** 2) continue
        const wx = cx + (i + 0.5) * cell,
          wz = cz + (j + 0.5) * cell
        const kind = landClass(data, wx, wz)
        if (!kind || near.some((k) => Math.hypot(sites[k].x - wx, sites[k].z - wz) < 2440)) continue
        const angle = (Math.floor(hash(wx, wz) * 6) * Math.PI) / 12
        for (let k = 0; k < 6; k++) {
          const a = hash(wx + k, wz),
            b = hash(wx, wz + k + 8)
          const tree = kind === 1
          const px = wx + (tree ? (a - 0.5) * 224 : ((k % 3) - 1) * 76 + (a - 0.5) * 18)
          const pz = wz + (tree ? (b - 0.5) * 224 : (k < 3 ? -45 : 45) + (b - 0.5) * 25)
          const base = elevation(heights, px, pz)
          if (base <= 0) continue
          const h = tree ? 16 + 14 * b : 8 + 17 * b
          pose.position.set(px - cx, base + h * 0.5 - 3, pz - cz)
          pose.rotation.y = angle
          if (tree) {
            pose.scale.set(8 + 6 * a, h + 6, 8 + 6 * a)
            color.setRGB(0.026 + a * 0.045, 0.085 + a * 0.095, 0.038 + b * 0.038)
          } else {
            pose.scale.set(25 + a * 23, h + 6, 17 + b * 9)
            color.setHex(roofs[Math.floor(a * roofs.length)])
          }
          pose.updateMatrix()
          const mesh = tree ? trees : buildings,
            id = tree ? forest++ : homes++
          mesh.setMatrixAt(id, pose.matrix)
          mesh.setColorAt(id, color)
        }
      }
    trees.count = forest
    buildings.count = homes
    for (const mesh of [trees, buildings]) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }
}
