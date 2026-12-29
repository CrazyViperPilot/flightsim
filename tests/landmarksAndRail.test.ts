import { readFileSync } from 'node:fs'
import { it, expect } from 'vitest'
import * as T from 'three'
import { approachCastle, castleNames, castles } from '../src/world/castleSites'
import { castleGeometry } from '../src/world/castles'
import { elevation, landscapes, sampleCount, trainApproach } from '../src/world/germany'
import { pathIndex } from '../src/world/countryside'
import { railRuns, trains } from '../src/world/railway'
import { riverBridges } from '../src/world/riverBridges'
import { localSpans, wireHeight } from '../src/world/powerLines'
import { airports } from '../src/world/airports'

const heights = new Uint16Array(readFileSync('public/germany/height.bin').buffer)
it.each(castleNames)('%s has a clear fly-by and the castle fits the sight', (name) => {
  const site = castles[name],
    start = approachCastle(name)
  const angle = ((start.heading ?? 0) * Math.PI) / 180
  const alt = elevation(heights, start.x, start.z) + start.heightAGL!
  let closest = Infinity
  for (let m = 0; m < 7800; m += 50) {
    const x = start.x + m * Math.sin(angle),
      z = start.z - m * Math.cos(angle)
    expect(alt - elevation(heights, x, z)).toBeGreaterThan(240)
    closest = Math.min(closest, Math.hypot(site.x - x, site.z - z))
  }
  expect(closest).toBeGreaterThan(200)
  expect(closest).toBeLessThan(450)
  const geometry = castleGeometry(name, heights)
  geometry.computeBoundingBox()
  const bounds = geometry.boundingBox!
  expect(bounds.max.y + site.base).toBeGreaterThan(site.aim)
  expect(bounds.min.y + site.base).toBeLessThan(0)
  expect(geometry.attributes.position.count).toBe(geometry.attributes.color.count)
  expect(geometry.attributes.position.count).toBeGreaterThan(5000)
  expect(bounds.max.y + site.base - site.aim).toBeLessThan(site.width / 3)
  geometry.dispose()
})

const flat = new Uint16Array(sampleCount).fill(60)
const rails = [
  {
    id: 37,
    line: [
      { x: -12000, z: 0 },
      { x: 12000, z: 0 },
    ],
  },
]
it('keeps six cars on the correct track through tile changes and replay', () => {
  function visible(east: number, seconds: number) {
    const runs = railRuns(
      rails,
      east,
      0,
      flat,
      () => true,
      () => undefined,
    )
    const cars: T.Vector3[] = []
    for (const run of runs)
      trains(run, seconds, (p) => {
        if (Math.abs(p.x) < 1750) cars.push(p)
      })
    return cars
  }
  const cars = visible(0, 0)
  expect(cars.length).toBeGreaterThanOrEqual(6)
  expect(cars).toEqual(visible(4000, 0))
  expect(cars).not.toEqual(visible(0, 2))
  for (let j = 1; j < 6; j++) {
    expect(Math.abs(cars[j].z)).toBeCloseTo(2.1)
    expect(cars[j].distanceTo(cars[j - 1])).toBeCloseTo(24)
  }
})
it('separates rail data from roads and spans water only with a railway deck', () => {
  const paths = readFileSync('public/germany/paths.bin')
  const near = pathIndex(
    paths.buffer.slice(paths.byteOffset, paths.byteOffset + paths.byteLength) as ArrayBuffer,
  )
  expect(near(...landscapes[trainApproach]).some((p) => p.kind === 15)).toBe(true)
  const bridges = riverBridges(new T.Group(), flat)
  const runs = () => railRuns(rails, 0, 0, flat, (x) => Math.abs(x) > 200, bridges.railwayDeck)
  const span = { a: { x: -160, z: 0 }, b: { x: 160, z: 0 }, length: 320, width: 34 }
  bridges.refresh([span], 0, 0)
  expect(runs()).toHaveLength(2)
  bridges.refresh([{ ...span, width: 12 }], 0, 0)
  expect(runs()).toHaveLength(1)
  expect(runs()[0].points.find((p) => Math.abs(p.x) < 15)!.y).toBeGreaterThan(74)
})
it('uses the overhead network, sags between supports and keeps runways clear', () => {
  const grid = JSON.parse(readFileSync('public/germany/grid.json', 'utf8'))
  expect(grid).toHaveLength(284)
  const [x, z] = landscapes['Freileitung · Börde']
  const spans = localSpans(grid, x, z, heights, () => true)
  expect(spans.length).toBeGreaterThan(10)
  expect(localSpans(grid, x, z, heights, () => false)).toHaveLength(0)
  for (const [a, b] of spans) {
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThanOrEqual(345.01)
    expect(wireHeight(a.y, b.y, 29, 0)).toBe(a.y + 29)
    expect(wireHeight(a.y, b.y, 29, 1)).toBeCloseTo(b.y + 29)
    expect(wireHeight(a.y, b.y, 29, 0.5)).toBeCloseTo((a.y + b.y) * 0.5 + 20)
  }
  const strip = airports.EDDM.strips[0]
  expect(
    localSpans([[strip.start, strip.finish]], strip.start[0], strip.start[1], flat, () => true),
  ).toEqual([])
})
