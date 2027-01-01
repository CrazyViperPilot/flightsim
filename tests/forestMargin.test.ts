import * as T from 'three'
import { expect, it } from 'vitest'
import { sampleCount } from '../src/world/germany'
import { coverBytes, regionalCover } from '../src/world/regionalCover'

it('steps down both crown layers near a clearing and leaves the forest interior intact', () => {
  const parent = new T.Group()
  let boundary = -500
  const cover = regionalCover(
    parent,
    new Uint8Array(coverBytes),
    new Uint16Array(sampleCount).fill(60),
    (x, z) => (x < boundary ? 0 : z < 0 ? 2 : 3),
  )
  const children = parent.children[0].children
  const layers = [children.slice(0, 2), children.slice(-2)] as T.InstancedMesh[][]
  function snapshot() {
    cover.update(0, 0, false, 120)
    return layers.map((meshes) => {
      const heights = new Map<string, { x: number; height: number }>()
      for (const mesh of meshes) {
        const a = mesh.instanceMatrix.array
        for (let i = 0; i < mesh.count * 16; i += 16) {
          const x = a[i + 12],
            z = a[i + 14]
          if (x < boundary) throw Error('tree inside clearing')
          if (x >= 0 && x < 150 && Math.abs(z) < 700) heights.set(`${x},${z}`, { x, height: a[i + 5] })
        }
      }
      return heights
    })
  }
  const interior = snapshot()
  // Move away to rebuild the same tile with an opening immediately to the west.
  cover.update(8000, 0, false, 120)
  boundary = 0
  snapshot().forEach((margin, layer) => {
    expect(margin.size).toBe(interior[layer].size)
    let shortened = 0
    for (const [position, { x, height }] of margin) {
      const original = interior[layer].get(position)!.height
      if (x >= 40) expect(height).toBe(original)
      else if (height < original) shortened++
    }
    expect(shortened).toBeGreaterThan(10)
  })
})
