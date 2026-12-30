import { expect, it } from 'vitest'
import * as T from 'three'
import { avionics } from '../src/cockpit/avionics'
import { panelLighting, wearTile } from '../src/cockpit/lighting'
import { dialCover, dialGlass, dialRadius } from '../src/cockpit/dialGlass'

it('tracks both independent screens through all five brightness levels and reset', () => {
  const panel = avionics()
  const lighting = panelLighting()
  const spill = lighting.sources.value
  panel.select('leftMfd')
  for (let i = 0; i < 4; i++) panel.select('mfdLevel-')
  let previous = 0
  for (let i = 0; i < 5; i++) {
    lighting.refresh(panel)
    expect(spill.x).toBe(0)
    expect(spill.y).toBeGreaterThan(previous)
    previous = spill.y
    panel.select('mfdLevel+')
  }
  expect(previous).toBe(1)
  panel.select('rightMfd')
  lighting.refresh(panel)
  expect(spill.y).toBe(0)
  panel.reset()
  lighting.refresh(panel)
  expect(spill.toArray()).toEqual([1, 1, 0, 0])
})

it('keeps keypad, flood and gauge edge lighting independent in night mode', () => {
  const panel = avionics()
  const lighting = panelLighting()
  const glass = dialGlass({ value: 0.09 }, lighting)
  panel.setNight(true)
  lighting.refresh(panel)
  const { sources, gauges } = glass.uniforms
  expect(sources.value.w).toBe(0.5)
  expect(sources.value.z).toBe(1)
  expect(gauges.value).toBe(1)
  panel.select('gauges')
  panel.select('flood+')
  lighting.refresh(panel)
  expect(gauges.value).toBe(0)
  expect(sources.value.w).toBe(0.75)
  expect(sources.value.z).toBe(1)
  panel.select('keys')
  lighting.refresh(panel)
  expect(sources.value.z).toBe(0)
  expect(sources.value.w).toBe(0.75)
  panel.select('restore')
  lighting.refresh(panel)
  expect(gauges.value).toBe(1)
  expect(sources.value.w).toBe(0.5)
})

it('fits the covers inside their bezels with clearance above the pointer hubs', () => {
  const { position, uv } = dialCover().attributes
  let max = 0,
    rim = 0
  for (let i = 0; i < position.count; i++) {
    const radius = Math.hypot(position.getX(i), position.getY(i))
    max = Math.max(max, radius)
    if (radius < 0.005) expect(position.getZ(i)).toBeGreaterThan(0.003)
    if (radius > dialRadius - 0.0001) {
      expect(position.getZ(i)).toBeCloseTo(0, 6)
      rim++
    }
    const distance = Math.hypot(2 * uv.getX(i) - 1, 2 * uv.getY(i) - 1)
    expect(distance * dialRadius).toBeCloseTo(radius, 6)
  }
  expect(rim).toBeGreaterThan(32)
  expect(max).toBeCloseTo(0.044, 6)
})

it('rebuilds the same filtered wear pattern with fine scratches and sparse chips', () => {
  const a = wearTile()
  const data = a.image.data as Uint8Array
  expect(Buffer.from(data).equals(Buffer.from(wearTile().image.data as Uint8Array))).toBe(true)
  expect(a.wrapS).toBe(T.RepeatWrapping)
  expect(a.wrapT).toBe(T.RepeatWrapping)
  expect(a.generateMipmaps).toBe(true)
  for (const channel of [0, 1]) {
    const count = data.filter((v, i) => i % 4 === channel && v > 0).length
    expect(count).toBeGreaterThan(500)
    expect(count).toBeLessThan(data.length / 20)
  }
})
