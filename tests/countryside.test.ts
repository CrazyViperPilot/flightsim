import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import * as T from 'three'
import { pathIndex } from '../src/world/countryside'
import { regionalCover, coverBytes } from '../src/world/regionalCover'
import { landscapes, motorwayApproach, sampleCount } from '../src/world/germany'

it('indexes a path crossing multiple cells once and rejects partial records', () => {
  const data = new Uint16Array([8, 2, 24000, 30000, 27000, 32000])
  const lookup = pathIndex(data.buffer)
  expect(lookup(0, 0)).toHaveLength(1)
  expect(lookup(-16000, -32000)).toHaveLength(1)
  expect(lookup(125000, -90000)).toHaveLength(0)
  expect(() => pathIndex(data.buffer.slice(0, -2))).toThrow('Landschaftsdaten')
  expect(() => pathIndex(data.buffer.slice(0, -1))).toThrow('Landschaftsdaten')
})

it('layers transport grounds below the A5 and preserves the Loreley river and forest data', () => {
  const data = readFileSync('public/germany/paths.bin')
  const nearby = pathIndex(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer,
  )
  const bensheim = nearby(...landscapes[motorwayApproach]).map((p) => p.kind)
  expect(bensheim).toContain(14)
  expect(bensheim.indexOf(14)).toBeGreaterThan(bensheim.lastIndexOf(4))
  expect(bensheim.indexOf(7)).toBeGreaterThan(bensheim.lastIndexOf(14))
  const paths = nearby(-194000, 122000)
  const kinds = new Set(paths.map((p) => p.kind))
  for (const kind of [1, 2, 3, 8, 13]) expect(kinds.has(kind)).toBe(true)
  // The main channel in this reach is stored as a polygon rather than a line.
  const rhine = paths.find(
    ({ kind, points }) =>
      kind === 13 &&
      points.some(
        (u, i) =>
          i % 2 === 0 &&
          Math.hypot(u * 16 - 400000 + 194600, points[i + 1] * 16 - 512000 - 119000) < 1200,
      ),
  )
  expect(rhine).toBeDefined()
  expect(nearby(-190000, 122000)).toContain(rhine)
})

it('replays the same tree positions and shadows and trims instances for XR', () => {
  const scene = new T.Group()
  const heights = new Uint16Array(sampleCount).fill(60)
  const land = regionalCover(scene, new Uint8Array(coverBytes), heights, (x) => (x > 0 ? 2 : 3))
  const trees = scene.children[0].children.slice(0, 2) as T.InstancedMesh[]
  const count = () => trees.reduce((n, mesh) => n + mesh.count, 0)
  land.update(0, 0, false)
  const full = count()
  const positions = trees.map((mesh) => mesh.instanceMatrix.array.slice(0, 160))
  const shadows = land.shadows.image.data!.slice()
  expect(full).toBeGreaterThan(10000)
  expect(shadows.some((value) => value !== 0)).toBe(true)
  for (const tree of trees) expect(tree.count).toBeLessThanOrEqual(tree.instanceMatrix.count)
  land.update(0, 0, true)
  expect(count()).toBeLessThan(full / 2)
  land.update(15000, -19000, false)
  land.update(0, 0, false)
  expect(count()).toBe(full)
  expect(trees.map((mesh) => mesh.instanceMatrix.array.slice(0, 160))).toEqual(positions)
  expect(Buffer.from(land.shadows.image.data!).equals(Buffer.from(shadows))).toBe(true)
})

it('keeps the open water of the Obersee continuous across the national data boundary', () => {
  const data = readFileSync('public/germany/paths.bin')
  const near = pathIndex(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer,
  )
  const lakes = near(-77000, 398000).filter((path) => path.kind === 13)
  // Trace a north-south line across the former closure near the ferry route.
  const inside = (south: number) =>
    lakes.some(({ points }) => {
      const col = (400000 - 77000) / 16,
        row = (512000 + south) / 16
      let water = false
      for (let i = 2; i < points.length; i += 2) {
        const x = points[i - 2],
          z = points[i - 1],
          u = points[i],
          v = points[i + 1]
        if (x === 65535 || u === 65535) continue
        if (x > col !== u > col && z + ((v - z) * (col - x)) / (u - x) > row) water = !water
      }
      return water
    })
  expect(inside(391000)).toBe(false)
  for (let z = 394000; z <= 403000; z += 250) expect(inside(z)).toBe(true)
  expect(inside(408000)).toBe(false)
})
