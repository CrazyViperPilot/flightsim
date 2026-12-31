import { readFileSync } from 'node:fs'
import * as T from 'three'
import { it, expect } from 'vitest'
import { landscapes, sampleCount, elevation } from '../src/world/germany'
import { waterUniforms } from '../src/world/waves'
import { shipping, shippingRoutes, vessel } from '../src/world/shipping'
import { landClass, regionalCover } from '../src/world/regionalCover'
import { turbineSites, windFarms } from '../src/world/wind'
import farms from '../src/world/windFarms.json'

const rivers = JSON.parse(readFileSync('public/germany/waterways.json', 'utf8')) as number[][][]
const cover = new Uint8Array(readFileSync('public/germany/cover.bin'))
const heights = new Uint16Array(readFileSync('public/germany/height.bin').buffer)

it('keeps ferries on continuous loops and routes barges past the Rhine approach', () => {
  const routes = shippingRoutes(rivers)
  expect(rivers).toHaveLength(4)
  expect(routes.filter((r) => r.lake)).toHaveLength(5)
  for (const r of routes) {
    expect(r.length).toBeGreaterThan(10000)
    if (!r.lake) continue
    const a = vessel(r, 0, 0)!
    const b = vessel(r, 0, 1)!
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(8, 0)
    const lap = vessel(r, 0, r.length / 8)!
    expect(lap.x).toBeCloseTo(a.x)
    expect(lap.z).toBeCloseTo(a.z)
  }
  for (const name of ['Fähre · Bodensee', 'Frachter · Rhein']) {
    const [x, z] = landscapes[name]
    const positions = routes.flatMap((r) => Array.from({ length: r.count }, (_, i) => vessel(r, i, 14)))
    expect(positions.some((p) => p && Math.hypot(p.x - x, p.z - z) < 120)).toBe(true)
  }
})

it('rejects boats on dry ground and at bridges, and repeats a crossing after a tile change', () => {
  const root = new T.Group()
  let wet = false,
    blocked = false
  const scene = shipping(
    root,
    heights,
    rivers,
    () => wet,
    () => blocked,
    waterUniforms(new T.Texture()),
  )
  const [barge, , wake] = root.children as T.InstancedMesh[]
  const [x, z] = landscapes['Frachter · Rhein']
  const update = (east: number) => {
    scene.refresh(east, z)
    scene.update(x, z, 24, false)
    const positions = []
    for (let i = 0; i < barge.count; i++) {
      const m = new T.Matrix4()
      barge.getMatrixAt(i, m)
      const pos = new T.Vector3().setFromMatrixPosition(m)
      positions.push([Math.round(pos.x + east), Math.round(pos.z + z)])
    }
    return positions
  }
  expect(update(x)).toEqual([])
  wet = true
  blocked = true
  expect(update(x)).toEqual([])
  blocked = false
  const first = update(x)
  expect(first.length).toBeGreaterThan(0)
  expect(wake.count).toBe(barge.count)
  expect(update(x + 4000)).toEqual(first)
})

it('separates turbines from each other and locates their bases on the terrain or sea', () => {
  const sites = turbineSites(cover, heights)
  expect(farms).toHaveLength(24)
  expect(sites.length).toBeGreaterThan(850)
  expect(farms.every(([x, z]) => sites.some((s) => Math.hypot(s.x - x, s.z - z) < 1900))).toBe(true)
  for (const [i, s] of sites.entries()) {
    expect(s.y).toBe(elevation(heights, s.x, s.z))
    expect(landClass(cover, s.x, s.z)).toBe(s.y === 0 ? 3 : 0)
    expect(sites.slice(0, i).some((b) => (b.x - s.x) ** 2 + (b.z - s.z) ** 2 < 340 ** 2)).toBe(false)
  }
})

it('animates rotors around fixed hubs using replay time and switches warning beacons at night', () => {
  const root = new T.Group()
  const wind = windFarms(root, cover, heights)
  wind.refresh(...landscapes['Windpark · Fehmarn'])
  const [towers, rotors] = root.children as T.InstancedMesh[]
  expect(towers.count).toBeGreaterThan(10)
  expect(towers.count).toBe(rotors.count)
  function at(time: number, lit: boolean) {
    wind.update(time, lit)
    const m = new T.Matrix4()
    rotors.getMatrixAt(0, m)
    return m
  }
  const first = at(0, false)
  expect(root.children[2].visible).toBe(false)
  const next = at(0.4, true)
  expect(root.children[2].visible).toBe(true)
  expect(next.elements.slice(12)).toEqual(first.elements.slice(12))
  expect(next.elements).not.toEqual(first.elements)
  expect(at(0, false).elements).toEqual(first.elements)
})

it('keeps the settlement layout fixed and reduces houses for performance mode', () => {
  const root = new T.Group()
  const towns = regionalCover(root, cover, new Uint16Array(sampleCount).fill(60), () => 4)
  const [x, z] = landscapes['Burg auf Fehmarn']
  const [trees, , homes] = root.children[0].children as T.InstancedMesh[]
  towns.update(x, z, false)
  const lamps = root.getObjectByName('Village street lights') as T.InstancedMesh
  const posts = lamps.count
  expect(posts).toBeGreaterThan(0)
  expect(towns.gardens.active.value).toBe(1)
  const n = homes.count
  const first = homes.instanceMatrix.array.slice(0, 64)
  expect(n).toBeGreaterThan(100)
  expect(trees.count).toBeGreaterThan(20)
  towns.update(x, z, true)
  expect(homes.count).toBeLessThan(n)
  expect(lamps.count).toBe(0)
  expect(towns.gardens.active.value).toBe(0)
  towns.update(x, z, false)
  expect(homes.instanceMatrix.array.slice(0, 64)).toEqual(first)
  expect(lamps.count).toBe(posts)
  towns.update(x, z, false, 4000)
  expect(lamps.count).toBe(0)
  expect(towns.gardens.active.value).toBe(0)
})

it('matches ferry wake speed to the route and clears the mirror bounds away from water', () => {
  const parent = new T.Group()
  const ships = shipping(
    parent,
    heights,
    [],
    () => true,
    () => false,
    waterUniforms(new T.Texture()),
  )
  const [, ferry, wake] = parent.children as T.InstancedMesh[]
  const [x, z] = landscapes['Fähre · Bodensee']
  ships.refresh(x, z)
  ships.update(x, z, 14, false)
  expect(ferry.count).toBeGreaterThan(0)
  expect(wake.count).toBe(ferry.count)
  const pose = new T.Matrix4()
  for (let i = 0; i < ferry.count; i++) {
    ferry.getMatrixAt(i, pose)
    expect(ships.waterBounds.distanceToPoint(new T.Vector3().setFromMatrixPosition(pose))).toBeLessThan(
      0.001,
    )
    expect(wake.geometry.getAttribute('speed').getX(i)).toBe(8)
  }
  ships.refresh(0, 0)
  ships.update(0, 0, 14, false)
  expect(ships.waterBounds.isEmpty()).toBe(true)
  expect(wake.visible).toBe(false)
})
