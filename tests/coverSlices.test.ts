import { createHash } from 'node:crypto'
import { afterEach, expect, it } from 'vitest'
import * as T from 'three'
import { coverBudget, coverBytes, regionalCover } from '../src/world/regionalCover'
import { sampleCount } from '../src/world/germany'

afterEach(() => {
  coverBudget.ms = Infinity
})
// toEqual() walks through megabytes of instance data byte by byte.
const digest = (data: ArrayBufferLike) => createHash('sha256').update(new Uint8Array(data)).digest('hex')
function tile() {
  const parent = new T.Group()
  const cover = regionalCover(
    parent,
    new Uint8Array(coverBytes).fill(0b10_10_10_10),
    new Uint16Array(sampleCount).fill(60),
    (x, z) => (Math.abs(z) > 900 ? 4 : x > 200 ? 2 : 3),
  )
  const meshes = parent.children[0].children as T.InstancedMesh[]
  const state = () => ({
    centre: cover.centre.toArray(),
    root: parent.children[0].position.toArray(),
    counts: meshes.map((m) => m.count),
    matrices: meshes.map((m) => digest(m.instanceMatrix.array.slice(0, m.count * 16).buffer)),
    shade: digest(cover.shadows.image.data!.slice().buffer),
    gardens: digest((cover.gardens.map.image.data as Uint8Array).slice().buffer),
  })
  return { cover, state }
}

it('prepares the next kilometre over several frames and swaps in the same scenery', () => {
  const direct = tile(),
    sliced = tile()
  direct.cover.update(0, 0, false, 200)
  direct.cover.update(620, 0, false, 200)
  sliced.cover.update(0, 0, false, 200)
  coverBudget.ms = 0
  const before = sliced.state()
  // Moving towards the boundary must not disturb what is on screen.
  let frames = 0
  for (let x = 360; x < 500; x += 10, frames++) sliced.cover.update(x, 0, false, 200)
  expect(sliced.state().shade).toBe(before.shade)
  // Close branches follow the aircraft in 100 m cells, the tile itself waits.
  expect(sliced.state().counts.slice(0, 8)).toEqual(before.counts.slice(0, 8))
  while (sliced.cover.centre.x === 0 && frames++ < 5000) sliced.cover.update(620, 0, false, 200)
  expect(frames).toBeGreaterThan(20)
  expect(sliced.state()).toEqual(direct.state())
})

it('completes a tile at once after a long jump or when the budget falls behind', () => {
  const { cover } = tile()
  cover.update(0, 0, false, 200)
  coverBudget.ms = 0
  cover.update(12000, -8000, false, 200)
  expect(cover.centre.toArray()).toEqual([12000, -8000])
  cover.update(12600, -8000, false, 200)
  expect(cover.centre.x).toBe(12000)
  cover.update(12810, -8000, false, 200)
  expect(cover.centre.x).toBe(13000)
})
