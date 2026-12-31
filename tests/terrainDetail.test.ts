import { readFileSync } from 'node:fs'
import * as T from 'three'
import { expect, it } from 'vitest'
import { fieldPlots } from '../src/world/fieldPlots'
import { halfDepth, halfWidth, sampleCount, spacing } from '../src/world/germany'
import { coverBytes, regionalCover, treeScale } from '../src/world/regionalCover'
import { terrainLight } from '../src/world/terrainLight'

it('matches planted hedgerows to the crop shader across plot and world tile boundaries', () => {
  const data = new Uint8Array(readFileSync('public/germany/plots.bin'))
  expect(() => fieldPlots(data.subarray(2))).toThrow('Felddaten')
  const plots = fieldPlots(data)
  expect(plots.map.flipY).toBe(true)
  function sites(x: number, z: number) {
    const visible = new Set<string>()
    let invalid = 0
    plots.hedges(x, z, (px, pz) => {
      // Reconstruct the shader UV in a different coordinate frame.
      const east = px + halfWidth + 28 * Math.sin((halfDepth - pz) * 0.0021)
      const north = halfDepth - pz + 22 * Math.sin(east * 0.0027)
      const col = Math.floor((0.96 * east + 0.28 * north) / 10) & 511
      const row = 511 - (Math.floor((0.96 * north - 0.28 * east) / 10) & 511)
      if (!(data[2 * (512 * row + col) + 1] & 128)) invalid++
      if (Math.hypot(px - 79500, pz + 82000) < 1500) visible.add(px + ',' + pz)
    })
    expect(invalid).toBe(0)
    return visible
  }
  const left = sites(79000, -82000)
  expect(left.size).toBeGreaterThan(300)
  expect(sites(80000, -82000)).toEqual(left)
})

it('keeps the near canopy fixed through height and position changes and skips it at altitude or in XR', () => {
  const parent = new T.Group()
  const trees = regionalCover(
    parent,
    new Uint8Array(coverBytes),
    new Uint16Array(sampleCount).fill(60),
    (x) => (Math.abs(x) < 100 ? 0 : x > 0 ? 2 : 3),
  )
  const layer = parent.children[0].children.slice(-2) as T.InstancedMesh[]
  function near(x: number, h: number) {
    trees.update(x, 0, false, h)
    const points: number[] = []
    for (const mesh of layer) {
      const instances = mesh.instanceMatrix.array
      for (let i = 0; i < mesh.count; i++) {
        const px = instances[16 * i + 12] + trees.centre.x,
          pz = instances[16 * i + 14]
        if (Math.abs(px) < 100) throw Error('tree inside exclusion zone')
        if (Math.hypot(px - 500, pz) < 500) points.push(px, pz)
      }
    }
    return points
  }
  const west = near(499, 249)
  const east = near(501, 251)
  expect(west.length).toBeGreaterThan(3000)
  expect(east.length).toBe(west.length)
  // Instance matrices are float32 relative to different kilometre origins.
  const drift = west.reduce((max, v, i) => Math.max(max, Math.abs(v - east[i])), 0)
  expect(drift).toBeLessThan(0.0001)
  near(501, 3800)
  expect(layer.every((mesh) => !mesh.visible && mesh.count === 0)).toBe(true)
  trees.update(501, 0, true, 120)
  expect(layer.every((mesh) => !mesh.visible && mesh.count === 0)).toBe(true)
})

it.each([125, 500])(
  'measures NW ridge slope on the %i m grid without changing the flight surface',
  (step) => {
    const geometry = new T.PlaneGeometry(16 * step, 16 * step, 16, 16).rotateX(-Math.PI / 2)
    const p = geometry.getAttribute('position')
    for (let i = 0; i < p.count; i++) p.setY(i, 0)
    terrainLight(geometry)
    const light = geometry.getAttribute('terrainLight')
    const centre = 8 * 17 + 8
    expect(light.getX(centre)).toBe(0)
    expect(light.getY(centre)).toBe(0)
    for (let i = 0; i < p.count; i++) if (p.getX(i) === -4 * step) p.setY(i, step * 2)
    const before = p.array.slice()
    terrainLight(geometry)
    expect(light.getX(centre)).toBeCloseTo(0.5 / Math.hypot(1, 5 / 6))
    expect(light.getY(centre)).toBeGreaterThan(0)
    expect(light.getX(centre - 5)).toBe(0)
    expect(light.array.every(Number.isFinite)).toBe(true)
    expect(p.array).toEqual(before)
  },
)

it('snaps round bales to windrows inside harvested fields across tile changes', () => {
  const data = new Uint8Array(readFileSync('public/germany/plots.bin'))
  const plots = fieldPlots(data)
  function visible(origin: number) {
    const points = new Set<string>()
    plots.bales(origin, -82000, (x, z, yaw) => {
      if (Math.hypot(x - 79500, z + 82000) > 730) return
      const east = x + halfWidth + 28 * Math.sin((halfDepth - z) * 0.0021)
      const north = halfDepth - z + 22 * Math.sin(east * 0.0027)
      const u = 0.96 * east + 0.28 * north,
        v = 0.96 * north - 0.28 * east
      const cell = 2 * ((511 - (Math.floor(v / 10) & 511)) * 512 + (Math.floor(u / 10) & 511))
      const code = data[cell + 1],
        angle = (data[cell] * 2.7) / 255 - 1.35
      expect(code).toBeGreaterThanOrEqual(114)
      expect(code).toBeLessThan(128)
      const row = u * Math.cos(angle) + v * Math.sin(angle) + (code * 52) / 127
      expect(Math.cos(0.49 * row)).toBeCloseTo(1, 6)
      const id = [x, z, yaw].join('/')
      expect(points.has(id)).toBe(false)
      points.add(id)
    })
    return points
  }
  const west = visible(79000)
  expect(west.size).toBeGreaterThan(30)
  expect(visible(80000)).toEqual(west)
})

it('keeps added boughs attached to existing trees and skips the detail meshes in Performance', () => {
  const parent = new T.Group()
  const trees = regionalCover(
    parent,
    new Uint8Array(coverBytes),
    new Uint16Array(sampleCount).fill(60),
    (x, z) => (Math.abs(z) < 120 ? (x > 500 ? 2 : 3) : 0),
    undefined,
    undefined,
    undefined,
    undefined,
    (_x, _z, plant) => plant(546, -240, 0.23),
  )
  const [leaves, firs, bales] = ['Leaf clusters', 'Fir branches', 'Straw bales'].map(
    (name) => parent.getObjectByName(name) as T.InstancedMesh,
  )
  function snapshot(x: number) {
    trees.update(x, 0, false, 130)
    const result: number[] = []
    for (const mesh of [leaves, firs, bales]) {
      expect(mesh.visible).toBe(true)
      expect(mesh.count).toBeLessThan(mesh.instanceMatrix.count)
      expect(mesh.geometry.index!.count / 3).toBeLessThanOrEqual(130)
      const data = mesh.instanceMatrix.array
      for (let i = 0; i < mesh.count; i++) {
        const east = data[16 * i + 12] + trees.centre.x
        const south = data[16 * i + 14] + trees.centre.y
        if (Math.hypot(east - 500, south) < 260) result.push(east, south)
      }
    }
    return result
  }
  const left = snapshot(499),
    right = snapshot(501)
  expect(left.length).toBeGreaterThan(400)
  expect(right.length).toBe(left.length)
  expect(left.every((x, i) => Math.abs(x - right[i]) < 0.0001)).toBe(true)
  expect(bales.count).toBe(1)
  expect((bales.children[0] as T.InstancedMesh).instanceMatrix).toBe(bales.instanceMatrix)
  trees.update(501, 0, true, 130)
  for (const mesh of [leaves, firs, bales]) {
    expect(mesh.visible).toBe(false)
    expect(mesh.count).toBe(0)
  }
  trees.update(501, 0, false, 3800)
  expect([leaves, firs, bales].every((m) => m.count === 0)).toBe(true)
})

it('keeps sunlight on the NW bearing across a 125 to 500 m transition', () => {
  const geometry = new T.PlaneGeometry(1, 1, 16, 16)
  const p = geometry.getAttribute('position')
  const axis = (i: number) => (i < 4 ? (i - 4) * 500 : (i - 4) * 125)
  for (let i = 0; i < p.count; i++) {
    const x = axis(i % 17),
      z = axis(Math.floor(i / 17))
    p.setXYZ(i, x, 1340 - 0.36 * x + 0.12 * z, z)
  }
  terrainLight(geometry)
  const light = geometry.getAttribute('terrainLight')
  // An inclined plane has a constant horizon slope and no concavities.
  const projected = (0.36 - (0.12 * 5) / 6) / Math.hypot(1, 5 / 6)
  for (const z of [3, 4, 7, 10])
    for (const x of [3, 4, 7, 10]) {
      expect(light.getX(x + z * 17)).toBeCloseTo(projected, 5)
      expect(light.getY(x + z * 17)).toBeCloseTo(0, 5)
    }
})

it('rejects cliff faces and thins the forest deterministically near the tree line', () => {
  const heights = new Uint16Array(sampleCount).fill(700)
  expect(treeScale(heights, 0, 0, 700)).toBe(1)
  const east = (halfDepth / spacing) * ((2 * halfWidth) / spacing + 1) + halfWidth / spacing + 1
  heights[east] = 1400
  expect(treeScale(heights, 0, 0, 700)).toBe(0)
  heights.fill(1560)
  const transect = () => Array.from({ length: 100 }, (_, i) => treeScale(heights, 10 * i, 0, 1560))
  const trees = transect()
  expect(transect()).toEqual(trees)
  expect(trees).toContain(0)
  expect(trees.some((scale) => scale > 0 && scale < 1)).toBe(true)
  expect(treeScale(heights, 0, 0, 1760)).toBe(0)
})
