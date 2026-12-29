import { foliage } from './foliage'
import * as T from 'three'
import { clearOfCorridor, hash, riverAxis, terrainHeight } from './height'

/** Deterministic valley and riparian pines, placed on the sampled terrain. */
export function createForest(): T.InstancedMesh {
  const { geometry, material } = foliage(true, 0.37, 0.5)
  const trees = new T.InstancedMesh(geometry, material, 7600)
  const obj = new T.Object3D()
  const tint = new T.Color()
  let count = 0
  // Leave the road crossings and front gardens open. Plant narrow pines
  // along the back fences, using the same mesh and instance budget.
  for (const x of [-587, -517, -447, -377]) {
    for (let i = 0; i < 60; i++) {
      const z = -873 + Math.floor(i / 6) * 222 + (i % 6) * 34
      if (hash(x, i) < 0.34 || Math.abs(z - 690) < 20) continue
      const h = 10 + hash(x, i + 100) * 8
      obj.position.set(x, terrainHeight(x, z) - 1.3, z)
      obj.scale.set(h * 0.61, h, h * 0.61)
      obj.rotation.y = hash(i, x) * Math.PI * 2
      obj.updateMatrix()
      trees.setMatrixAt(count, obj.matrix)
      trees.setColorAt(count, tint.setHex(hash(i, x) > 0.35 ? 0x395642 : 0x75844d))
      count++
    }
  }
  for (let i = 0; i < 17000 && count < trees.instanceMatrix.count; i++) {
    const riparian = i % 3 === 0
    const bank = -2160 - hash(i, 19) * 11400
    const grove = Math.floor(i / 24)
    const x = riparian
      ? riverAxis(bank) + (hash(i, 18) > 0.5 ? 1 : -1) * (70 + hash(i, 17) * 68)
      : (hash(grove, 66) - 0.5) * 7200 + hash(i, 1) * 215
    const z = riparian ? bank : 5800 - hash(grove, 42) * 18700 + hash(i, 3) * 160
    const ground = terrainHeight(x, z)
    if (
      ground > 1260 ||
      (!riparian && z > -2100 && x > -600 && x < 400) ||
      ground < 5 ||
      !clearOfCorridor(x, z) ||
      Math.abs(z + 5500) < 18
    )
      continue
    const height = hash(i, 21) * 13 + (riparian ? 10 : 17)
    obj.position.set(x, ground - 0.35, z)
    obj.rotation.y = hash(i, 34) * Math.PI * 2
    const width = height * (riparian ? 0.74 : 0.68)
    obj.scale.set(width, height, width)
    obj.updateMatrix()
    trees.setMatrixAt(count, obj.matrix)
    // Bank trees carry restrained lichen and autumn ochre; inland trees stay fir green.
    tint.setHex(riparian ? (hash(i, 36) > 0.68 ? 0x857347 : 0x526b3e) : 0x345348)
    tint.multiplyScalar(0.82 + hash(i, 34) * 0.38)
    trees.setColorAt(count, tint)
    count++
  }
  trees.count = count
  trees.instanceMatrix.needsUpdate = true
  if (trees.instanceColor) trees.instanceColor.needsUpdate = true
  trees.computeBoundingSphere()
  return trees
}
