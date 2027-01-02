import { hash } from '../src/world/height'
import * as T from 'three'
import { coverBytes, regionalCover } from '../src/world/regionalCover'
import { expect, it } from 'vitest'
import { airports, apronPlan } from '../src/world/airports'
import { cityNames, sites } from '../src/world/citySites'
import { cities, sampleCount } from '../src/world/germany'
import { house } from '../src/world/settlements'
import { areas, clearLot, coreBlock, densityAt, inApproach, urbanLots } from '../src/world/urbanPlan'

const berlin = areas.find((a) => a.name === 'Berlin')!
const lot = { x: 125, z: 125, width: 88, depth: 20, angle: Math.PI / 4 }

it('rejects a single reserved raster pixel inside a rotated wing, including away from centre and corners', () => {
  expect(clearLot(lot, () => 4)).toBe(true)
  for (const kind of [0, 1, 2, 3, 5]) {
    expect(clearLot(lot, (x, z) => (x > 137.5 && x < 150 && z > 137.5 && z < 150 ? kind : 4))).toBe(
      false,
    )
  }
  expect(clearLot({ ...lot, x: sites.Berlin.x, z: sites.Berlin.z }, () => 4)).toBe(false)
})

it('reserves the runway, apron and both extensions of every runway', () => {
  for (const code of Object.keys(airports) as (keyof typeof airports)[]) {
    const { position, centre } = apronPlan(code)
    const p = position(centre, 295)
    expect(inApproach(p.x, p.z)).toBe(true)
    for (const {
      start: [x, z],
      finish: [u, v],
    } of airports[code].strips) {
      const length = Math.hypot(u - x, v - z)
      for (const m of [-3500, 0, length / 2, length, length + 3500]) {
        expect(inApproach(x + ((u - x) * m) / length, z + ((v - z) * m) / length)).toBe(true)
      }
    }
  }
})

it('repeats the same layout with a fixed seed, independently of traversal and profile', () => {
  const plan = (i: number, simple = false) => urbanLots(203125 + i * 250, -143125, 0.73, berlin, simple)
  const first = [1, 2, 3].map((i) => plan(i))
  expect(first).toEqual([3, 2, 1].map((i) => plan(i)).reverse())
  expect(first[0]).not.toEqual(first[1])
  for (const b of plan(1, true)) expect(first[0]).toContainEqual(b)
})

it('increases coverage and building height from terraces to the core without exceeding the batch budget', () => {
  const geometry = house()
  expect(geometry.index!.count / 3).toBeLessThanOrEqual(26)
  let lastArea = 0,
    lastHeight = 0
  for (const strength of [0.25, 0.55, 0.95]) {
    let area = 0,
      height = 0
    for (let i = 0; i < 200; i++) {
      const args = [125 + 250 * i, 125, strength, berlin] as const
      const lots = urbanLots(...args, false)
      expect(lots.length).toBeLessThanOrEqual(16)
      expect(urbanLots(...args, true).length).toBeLessThanOrEqual(8)
      for (const b of lots) {
        area += b.width * b.depth
        height += b.height
        expect(b.height).toBeLessThanOrEqual(110)
      }
    }
    expect(area).toBeGreaterThan(lastArea)
    expect(height).toBeGreaterThan(lastHeight)
    lastArea = area
    lastHeight = height
  }
  expect(densityAt(berlin, berlin.x, berlin.z)).toBe(1)
  expect(densityAt(berlin, berlin.x + berlin.radius, berlin.z)).toBe(0)
})

it('bounds core density, keeps towers away from the landmark and leaves a through street', () => {
  let highest = 0
  for (let i = -20; i <= 20; i++)
    for (let j = -20; j <= 20; j++) {
      const radius = 115 * Math.hypot(i, j)
      const block = coreBlock(berlin, i, j, radius)
      expect(block.length).toBeLessThanOrEqual(4)
      for (const wing of block) {
        expect(wing.setback + wing.depth / 2).toBeLessThanOrEqual(46)
        expect(wing.width).toBeLessThanOrEqual(92)
        if (radius < 300) expect(wing.height).toBeLessThan(42)
        highest = Math.max(highest, wing.height)
      }
    }
  expect(highest).toBeGreaterThan(70)
  expect(highest).toBeLessThanOrEqual(110)
})

it('assigns the 15 landmark profiles first and provides a fallback for every other city', () => {
  expect(areas.slice(0, 15).map((a) => a.name)).toEqual(cityNames)
  expect(new Set(areas.map((a) => a.name))).toEqual(new Set(Object.keys(cities)))
  const profile = (name: string) => areas.find((a) => a.name === name)!
  expect(profile('Frankfurt').peak).toBeGreaterThan(berlin.peak)
  expect(profile('Hamburg').brick).toBeGreaterThan(berlin.brick)
  expect(profile('München').red).toBeGreaterThan(berlin.red)
})

it('keeps roof corners and the sides of curved arterial roads separate on both sides of the map', () => {
  let closest = Infinity
  for (let i = -16; i <= 16; i++)
    for (let j = -16; j <= 16; j++) {
      for (const density of [0.27, 0.52, 0.9])
        for (const lot of urbanLots(250 * i + 125, 250 * j + 125, density, berlin, false)) {
          const c = Math.cos(lot.angle),
            s = Math.sin(lot.angle)
          for (const a of [-0.54, 0, 0.54])
            for (const b of [-0.56, 0, 0.56]) {
              const x = lot.x + a * lot.width * c - b * lot.depth * s
              const z = lot.z + a * lot.width * s + b * lot.depth * c
              const v = z - 31 * Math.sin(x * 0.0054),
                u = x - 29 * Math.sin(v * 0.0061)
              for (const m of [u, v])
                closest = Math.min(closest, Math.abs(m - Math.round(m / 125) * 125))
            }
        }
    }
  expect(closest).toBeGreaterThan(9)
})

it('keeps the same silhouette across the 4.5 km tile boundary, with a bounded distant set', () => {
  const [x, z] = cities.Karlsruhe
  const root = new T.Group()
  const cover = regionalCover(
    root,
    new Uint8Array(coverBytes).fill(170),
    new Uint16Array(sampleCount).fill(60),
    () => 4,
  )
  const buildings = root.children[0].children[2] as T.InstancedMesh
  function towers(distance: number, simple: boolean) {
    cover.update(x, z + distance, simple, 210)
    const result: string[] = []
    for (let i = 0; i < buildings.count; i++) {
      const m = buildings.instanceMatrix.array
      const h = m[i * 16 + 5] * 7
      if (h < 37 || buildings.instanceColor!.getX(i) >= 0) continue
      const east = m[i * 16 + 12] + cover.centre.x,
        south = m[i * 16 + 14] + cover.centre.y
      result.push([east, south, h].map(Math.round).join('/'))
    }
    return result.sort()
  }
  const near = towers(0, false)
  expect(near.length).toBeGreaterThan(10)
  const far = towers(7600, true)
  expect(far.length).toBeLessThanOrEqual(128)
  expect(far).toEqual(near)
  expect(towers(0, true)).toEqual(near)
  // At 10 km the centre and the near side of the skyline must already
  // be in the buffer, including a half-tile offset of the aircraft.
  const approach = towers(10000, true)
  for (const address of near) {
    const [, south] = address.split('/').map(Number)
    if (south >= z) expect(approach).toContain(address)
  }
})

it('varies downtown rooflines with setbacks and leaves the belt clear of all four corners', () => {
  let stepped = 0
  for (const area of areas.filter((a) => a.landmark))
    for (let i = -20; i <= 20; i++)
      for (let j = -20; j <= 20; j++) {
        const r = 115 * Math.hypot(i, j)
        const block = coreBlock(area, i, j, r)
        if (
          block.some((wing) => wing.height > 52 && wing.setback === 0) &&
          block.some((wing) => wing.height < 24)
        )
          stepped++
        for (const wing of block) {
          if (r + Math.hypot(wing.width / 2, wing.depth / 2 + wing.setback) > 2270)
            throw Error(area.name + ' · ' + [i, j])
        }
      }
  expect(stepped).toBeGreaterThan(30)
})

it('reserves the same quantised park plots as the blue channel of the terrain detail atlas', () => {
  let mismatches = 0
  for (let i = -150; i < 150; i++)
    for (let j = -6; j < 6; j++) {
      const expected = [0, 1, 2, 3].filter(
        (k) => Math.floor(hash((i * 2 + (k % 2)) & 511, (j * 2 + (k >> 1)) & 511) * 255) < 0.073 * 255,
      )
      let parks = 0
      urbanLots(250 * i + 125, 250 * j + 125, 0.73, berlin, false, () => parks++)
      if (parks !== expected.length) mismatches++
    }
  expect(mismatches).toBe(0)
})

it('uses the same street plan and night mask in both ground variants without extra samplers', async () => {
  const { preprocessGroundVariant } = await import('../src/world/groundShader')
  const { default: landscape } = await import('../src/world/countryside.glsl?raw')
  for (const variant of ['full', 'lite'] as const) {
    const source = preprocessGroundVariant(landscape, variant)
    expect(source).toContain('urbanGround(')
    expect(source).toContain('avenueLight.y')
  }
  const { default: urban } = await import('../src/world/urbanGround.glsl?raw')
  expect(urban).not.toMatch(/\b(?:texture\w*|sampler\w*)\b/)
})
