import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as T from 'three'
import { runwayLayer } from '../src/world/runwayLayer'
import { trafficModels } from '../src/world/airportTraffic'
import { airports } from '../src/world/airports'

// Enough of a 2D canvas to run the painting code without a browser.
beforeEach(() => {
  vi.stubGlobal('document', {
    createElement() {
      const canvas = { width: 0, height: 0 }
      const context = new Proxy({} as Record<string, unknown>, {
        get: (own, key: string) => {
          if (key in own) return own[key]
          if (key === 'canvas') return canvas
          if (key === 'getImageData')
            return (_x: number, _y: number, w: number, h: number) => ({
              data: new Uint8ClampedArray(w * h * 4),
            })
          if (key === 'createRadialGradient') return () => ({ addColorStop() {} })
          return () => {}
        },
      })
      return Object.assign(canvas, { getContext: () => context })
    },
  })
})
afterEach(() => vi.unstubAllGlobals())

const { start, finish } = airports.EDDM.strips[0]
const x = (start[0] + finish[0]) / 2,
  z = (start[1] + finish[1]) / 2

it('builds an approaching airport hidden and shows it with its tile', () => {
  const parent = new T.Group(),
    layer = runwayLayer(parent)
  let frames = 0
  for (const wait of layer.approach(x + 25000, z)) frames += Number(wait === true)
  expect(frames).toBeGreaterThan(20)
  const count = parent.children.length
  expect(count).toBeGreaterThan(0)
  expect(parent.children.every((group) => !group.visible)).toBe(true)
  layer.refresh(x + 24000, z)
  expect(parent.children.some((group) => group.visible)).toBe(false)
  const before = [...parent.children]
  layer.refresh(x + 20000, z)
  expect(before.some((group) => group.visible)).toBe(true)
  expect(before.every((group) => parent.children.includes(group))).toBe(true)
  layer.refresh(x + 200000, z + 900000)
  expect(parent.children).toHaveLength(0)
})

it('continues an interrupted airport and completes it when a tile needs it', () => {
  const parent = new T.Group(),
    layer = runwayLayer(parent)
  const total = [...runwayLayer(new T.Group()).approach(x, z)].length
  // One step per plan, as if the target changed in every frame.
  for (let i = 0; i < 40; i++) layer.approach(x, z).next()
  expect([...layer.approach(x, z)].length).toBeLessThanOrEqual(total - 40)
  const count = parent.children.length

  const late = new T.Group(),
    other = runwayLayer(late)
  for (let i = 0; i < 40; i++) other.approach(x, z).next()
  expect(late.children).toHaveLength(0)
  other.refresh(x, z)
  expect(late.children.length).toBeGreaterThan(0)
  expect(late.children.length).toBeLessThanOrEqual(count)
  expect(late.children.every((group) => group.visible)).toBe(true)
})

it('models the shared aircraft and vehicles only once', () => {
  for (const _ of trafficModels());
  expect([...trafficModels()]).toHaveLength(0)
})
