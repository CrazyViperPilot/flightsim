import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { elevation, detailSpacing, nearHighlands, sampleCount } from '../src/world/germany'
import { bounds, dams } from '../src/world/highlands.json'

const data = new Uint16Array(readFileSync('public/germany/height.bin').buffer)
it('keeps the fine triangle heights on the same diagonal used for flight contact', () => {
  expect(data.length).toBe(sampleCount)
  expect(nearHighlands(34000, 420000)).toBe(true)
  expect(nearHighlands(0, 0)).toBe(false)
  for (const [x, z] of [
    [34000, 420000],
    [-179500, 373250],
    [-100750, 1750],
    [-171125, -32000],
  ]) {
    const h = (dx: number, dz: number) => elevation(data, x + dx * detailSpacing, z + dz * detailSpacing)
    expect(h(0.25, 0.25)).toBeCloseTo((2 * h(0, 0) + h(0, 1) + h(1, 0)) / 4)
    expect(h(0.75, 0.75)).toBeCloseTo((2 * h(1, 1) + h(0, 1) + h(1, 0)) / 4)
  }
})
it('blends each fine tile edge back into the national elevation grid', () => {
  for (const [west, north, east, south] of bounds) {
    for (let x = west; x < east; x += 1125)
      for (const z of [north, south]) {
        expect(Math.abs(elevation(data, x, z - 0.01) - elevation(data, x, z + 0.01))).toBeLessThan(0.6)
      }
    for (let z = north; z < south; z += 1125)
      for (const x of [west, east]) {
        expect(Math.abs(elevation(data, x - 0.01, z) - elevation(data, x + 0.01, z))).toBeLessThan(0.6)
      }
  }
})
it('levels the reservoir behind each dam and lowers the downstream bed', () => {
  for (const d of Object.values(dams)) {
    const a = (d.angle * Math.PI) / 180
    const bed = (v: number) => elevation(data, d.x + v * Math.sin(a), d.z + v * Math.cos(a))
    for (const z of [-250, -125, 0]) expect(bed(z)).toBeCloseTo(d.level)
    expect(bed(125)).toBeCloseTo(d.level - d.drop)
  }
})
it('keeps the alpine lake surfaces horizontal and preserves the Zugspitze anchor', () => {
  for (const [x, z, y] of [
    [33000, 416125, 973],
    [173750, 405750, 603],
    [174250, 409750, 613],
    [87000, 387000, 726],
  ]) {
    for (let i = -1; i <= 1; i++) expect(elevation(data, x + i * 125, z)).toBe(y)
  }
  expect(elevation(data, 34000, 420000)).toBe(2962)
})
