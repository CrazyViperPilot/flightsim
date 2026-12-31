import { expect, it } from 'vitest'
import * as T from 'three'
import { wearTile } from '../src/cockpit/lighting'

it('filters the half-millimetre wear texels without changing the linear mask values', () => {
  const tile = wearTile()
  expect([tile.image.width, tile.image.height]).toEqual([256, 256])
  expect(tile.colorSpace).toBe(T.NoColorSpace)
  expect(tile.magFilter).toBe(T.LinearFilter)
  expect(tile.minFilter).toBe(T.LinearMipmapLinearFilter)
})

it('keeps distant scoring weaker than chips and the grain centred at half intensity', () => {
  const { data, width, height } = wearTile().image
  if (!(data instanceof Uint8Array)) throw new Error('Expected an unsigned byte wear tile')
  // The final mip averages the whole tile. Broad, bright marks would
  // lighten even unbroken paint once the cockpit recedes from the eye.
  const mean = (channel: number) => {
    let sum = 0
    for (let i = channel; i < data.length; i += 4) sum += data[i]
    return sum / (width * height * 255)
  }
  expect(mean(0)).toBeGreaterThan(0)
  expect(mean(0)).toBeLessThan(mean(1))
  expect(mean(1)).toBeLessThan(0.015)
  expect(mean(2)).toBeCloseTo(0.5, 2)
})
