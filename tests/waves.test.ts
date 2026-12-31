import { expect, it } from 'vitest'
import * as T from 'three'
import { waveTexture } from '../src/world/waves'

it('repeats the wave field and filters distant crests', () => {
  const map = waveTexture()
  const other = waveTexture().image.data!
  expect(map.wrapS).toBe(T.RepeatWrapping)
  expect(map.wrapT).toBe(T.RepeatWrapping)
  expect(map.minFilter).toBe(T.LinearMipmapLinearFilter)
  expect(map.generateMipmaps).toBe(true)
  expect(map.image.data!.every((value, i) => value === other[i])).toBe(true)
})

it('stores signed east/north slopes matching the periodic height field across the seams', () => {
  const { width: n, data } = waveTexture().image
  if (!data) throw Error('Missing wave field')
  const height = (x: number, y: number) => data[4 * (((x + n) % n) + n * ((y + n) % n)) + 2]
  for (const axis of [0, 1]) {
    let energy = 0,
      gradient = 0,
      dot = 0
    for (let i = 0; i < n; i++) {
      const x = axis ? i : 0,
        y = axis ? 0 : i
      const slope = data[4 * (x + y * n) + axis] - 127.5
      const delta = axis ? height(x, y + 1) - height(x, y - 1) : height(x + 1, y) - height(x - 1, y)
      energy += slope * slope
      gradient += delta * delta
      dot += slope * delta
    }
    expect(dot / Math.sqrt(energy * gradient)).toBeGreaterThan(0.94)
  }
})
