import { expect, it } from 'vitest'
import { gust } from '../src/simulation/turbulence'
import { visionAt } from '../src/render/gVision'
import { frontCore } from '../src/world/weatherFront'

it('samples a continuous bounded wind field with deterministic phases', () => {
  const { x, z } = frontCore(0, 0, 0, 0)
  const wind = (t: number, h = 300, ground = 50) => gust(x + t * 200, z, t, h, ground, 'changeable')
  let peak = 0
  for (let i = 0; i < 1000; i++) {
    const t = i / 120
    expect(wind(t)).toBe(wind(t))
    expect(Math.abs(wind(t) - wind(t + 1 / 120))).toBeLessThan(0.25)
    peak = Math.max(peak, Math.abs(wind(t)))
    expect(wind(t, 50)).toBe(0)
    expect(wind(t, 6000)).toBe(0)
  }
  expect(peak).toBeGreaterThan(1)
  expect(peak).toBeLessThanOrEqual(5)
  expect(Math.abs(gust(x, z, 0, 300, 50, 'dry'))).toBeLessThan(Math.abs(wind(0)))
})
it('delays, clears and seeks the load effect in simulation time', () => {
  const records = Array.from({ length: 81 }, (_, i) => ({ time: i / 20, g: i < 50 ? 8 : 1 }))
  expect(visionAt(records, 1)).toBe(0)
  const peak = visionAt(records, 2.4)
  expect(peak).toBeGreaterThan(0.7)
  expect(visionAt(records, 2.7)).toBeLessThan(peak)
  expect(visionAt(records, 4)).toBe(0)
  expect(visionAt(records, 2.4)).toBe(peak)
})
