import { expect, it } from 'vitest'
import * as T from 'three'
import { gridIndex, gridNormals, tileGrids } from '../src/world/tileGrid'
import { tileRaster } from '../src/world/tileRaster'
import { due, nextTile, outside, reach, type Centre } from '../src/world/tileAhead'
import { elevation, sampleCount, spacing } from '../src/world/germany'

// Follows a straight flight and returns the tiles shown one after another.
function flight(from: Centre, heading: Centre, distance: number, delay = 300, step = 5) {
  let centre: Centre = { x: 0, z: 0 },
    before = from,
    plan: (Centre & { since: number }) | undefined,
    started = 0,
    furthest = 0,
    lost = ''
  const shown: string[] = []
  for (let s = 0; s <= distance; s += step) {
    const at = { x: from.x + heading.x * s, z: from.z + heading.z * s }
    const next = nextTile(centre, at, before, plan)
    if (next && (plan?.x !== next.x || plan.z !== next.z)) {
      plan = { ...next, since: s }
      started++
    }
    if (next && plan && s - plan.since >= delay && due(centre, at, next)) {
      centre = { x: next.x, z: next.z }
      shown.push(next.x / 4000 + ',' + next.z / 4000)
      plan = undefined
    }
    // One expect() per flight. A call for every step takes seconds.
    if (!lost && outside(centre, at)) lost = `${at.x},${at.z}`
    furthest = Math.max(furthest, Math.abs(at.x - centre.x), Math.abs(at.z - centre.z))
    before = at
  }
  expect(lost, 'first position outside the visible tile').toBe('')
  return { shown, started, furthest }
}

it('prepares each tile once on a straight flight and changes over at the border', () => {
  const { shown, started, furthest } = flight({ x: 0, z: 100 }, { x: 1, z: 0 }, 13900)
  expect(shown).toEqual(['1,0', '2,0', '3,0'])
  expect(started).toBe(4)
  expect(furthest).toBeLessThanOrEqual(2005)
})

it('stays inside the visible tile on every heading', () => {
  for (let degrees = 0; degrees < 360; degrees += 5)
    for (const offset of [-1300, 0, 700]) {
      const a = (degrees * Math.PI) / 180
      const run = flight({ x: offset, z: 0 }, { x: Math.sin(a), z: -Math.cos(a) }, 24000)
      expect(run.furthest).toBeLessThanOrEqual(reach)
      expect(run.started).toBeLessThanOrEqual(run.shown.length + 4)
    }
})

it('uses one diagonal tile when a flight crosses a corner', () => {
  const d = Math.SQRT1_2
  expect(flight({ x: 0, z: 0 }, { x: d, z: d }, 5000).shown).toEqual(['1,1'])
})

it('keeps its plan during a pause and drops it on the way back', () => {
  const centre = { x: 0, z: 0 },
    at = { x: 1500, z: 0 },
    plan = { x: 4000, z: 0 }
  expect(nextTile(centre, at, at, plan)).toBe(plan)
  expect(nextTile(centre, at, { x: 1510, z: 0 }, plan)).toBeUndefined()
  expect(nextTile(centre, { x: 900, z: 0 }, { x: 890, z: 0 })).toBeUndefined()
})

it('matches the triangles and normals of the three.js plane', () => {
  const plane = new T.PlaneGeometry(9000, 9000, 40, 40)
  expect(Array.from(gridIndex(40).array)).toEqual(Array.from(plane.index!.array))
  const p = plane.attributes.position
  for (let i = 0; i < p.count; i++)
    p.setXYZ(i, p.getX(i), 300 * Math.sin(i * 0.31) + 90 * Math.cos(i * 1.7), -p.getY(i))
  const other = plane.clone()
  plane.computeVertexNormals()
  for (const _ of gridNormals(other));
  const a = plane.attributes.normal.array,
    b = other.attributes.normal.array
  expect(a.every((v, i) => Math.abs(v - b[i]) < 1e-6)).toBe(true)
})

it('builds the next grid beside the one on screen', () => {
  const heights = new Uint16Array(sampleCount)
  for (let i = 0; i < heights.length; i++) heights[i] = 300 + (i % 97)
  const grids = tileGrids(heights)
  const run = (x: number, z: number, shown: T.BufferGeometry) => {
    const steps = grids.build(x, z, shown)
    for (;;) {
      const step = steps.next()
      if (step.done) return step.value
    }
  }
  const first = run(0, -200000, grids.initial).geometry
  expect(first).not.toBe(grids.initial)
  const p = first.attributes.position
  const copy = Array.from(p.array)
  const second = run(4000, -200000, first).geometry
  expect(second).not.toBe(first)
  expect(Array.from(p.array)).toEqual(copy)
  for (const i of [0, 777, p.count - 1])
    expect(p.getY(i)).toBeCloseTo(elevation(heights, p.getX(i), p.getZ(i) - 200000), 2)
  expect(second.attributes.position.getX(1) - second.attributes.position.getX(0)).toBe(spacing)
})

it('shows a map only after the exchange and stores it south to north', () => {
  const size = 600
  let red = 40
  const context = {
    getImageData: (_x: number, top: number, w: number, h: number) => {
      const data = new Uint8ClampedArray(w * h * 4)
      for (let j = 0; j < h; j++) data.fill((top + j) % 200, j * w * 4, (j + 1) * w * 4)
      data[0] = red
      return { data }
    },
  } as unknown as CanvasRenderingContext2D
  const raster = tileRaster(size)
  const empty = raster.uniform.value
  let frames = 0
  for (const wait of raster.read(context)) frames += Number(wait)
  expect(frames).toBe(2)
  expect(raster.uniform.value).toBe(empty)
  raster.swap()
  const shown = raster.data!
  expect(raster.uniform.value.image as { data: Uint8Array }).toMatchObject({ data: shown })
  expect(shown[4]).toBe(199)
  expect(shown[(size - 1) * size * 4]).toBe(40)
  red = 90
  for (const _ of raster.read(context));
  expect(raster.data).toBe(shown)
  expect(shown[(size - 1) * size * 4]).toBe(40)
  raster.swap(false)
  expect(raster.uniform.value).toBe(empty)
})
