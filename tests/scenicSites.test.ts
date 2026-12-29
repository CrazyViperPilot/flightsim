import { mountains, type Mountain } from '../src/world/mountainSites'
import { mountainModel } from '../src/world/mountainModels'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import * as T from 'three'
import { approachScenic, scenery, scenicNames } from '../src/world/scenicSites'
import { scenicLayer } from '../src/world/scenicLayer'
import { scenicGeometry } from '../src/world/scenicModels'
import { elevation, margin } from '../src/world/germany'
import { pathIndex } from '../src/world/countryside'
import { coverBytes, regionalCover } from '../src/world/regionalCover'

const heights = new Uint16Array(readFileSync('public/germany/height.bin').buffer)

it.each(scenicNames)('%s approach passes beside the landmark above its highest point', (name) => {
  const start = approachScenic(name)
  const site = scenery[name]
  expect(start.scenic).toBe(name)
  expect(margin(start)).toBeGreaterThan(12000)
  const alt = elevation(heights, start.x, start.z) + start.heightAGL!
  const a = (start.heading! * Math.PI) / 180
  let distance = Infinity
  for (let m = 0; m < 8000; m += 50) {
    const x = start.x + m * Math.sin(a),
      z = start.z - m * Math.cos(a)
    expect(alt - elevation(heights, x, z)).toBeGreaterThan(175)
    distance = Math.min(distance, Math.hypot(site.x - x, site.z - z))
  }
  expect(distance).toBeGreaterThan(230)
  expect(distance).toBeLessThan(500)
  const model =
    name in mountains
      ? mountainModel(name as Mountain, heights, new T.MeshLambertMaterial(), { value: 0 }).geometry
      : scenicGeometry(name)
  model.computeBoundingBox()
  const bounds = model.boundingBox!
  expect(bounds.min.y).toBeLessThan(0)
  expect(bounds.max.y).toBeGreaterThan(site.aim)
  expect(alt - elevation(heights, site.x, site.z) - bounds.max.y).toBeGreaterThan(180)
  expect(model.attributes.position.count).toBe(model.attributes.color.count)
  model.dispose()
})

it('preserves the rotating light, world position and target after a tile change', () => {
  const scene = new T.Group(),
    level = { value: 0 }
  const layer = scenicLayer(scene, heights, level)
  const name = 'Westerheversand'
  const { x, z } = scenery[name]
  layer.refresh(x, z)
  expect(layer.update(x, z, 2)?.label).toBe(name)
  const tower = scene.children[0],
    beam = tower.children[0]
  expect(beam.visible).toBe(false)
  level.value = 1
  layer.update(x, z, 4)
  expect(beam.visible).toBe(true)
  const angle = beam.rotation.y
  layer.update(x, z, 7)
  expect(beam.rotation.y).not.toBe(angle)
  layer.refresh(x + 4000, z)
  layer.update(x, z, 4)
  expect(beam.rotation.y).toBe(angle)
  expect(tower.position.x).toBe(-4000)
  expect(layer.blocked(x, z)).toBe(true)
  layer.refresh(0, 0)
  expect(layer.update(0, 0, 10)).toBeUndefined()
  expect(tower.visible).toBe(false)
  expect(layer.blocked(x, z)).toBe(false)
})

it('distinguishes tidal flats, marine water, beach and industrial lot polygons', () => {
  const data = readFileSync('public/germany/paths.bin')
  const near = pathIndex(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer,
  )
  const { x, z } = scenery.Westerheversand
  const coast = near(x, z).map((p) => p.kind)
  expect(coast).toEqual(expect.arrayContaining([16, 17, 18]))
  const plant = scenery['Kraftwerk · Niederaußem']
  const kinds = near(plant.x, plant.z).map((p) => p.kind)
  expect(kinds).toContain(19)
  expect(kinds).not.toContain(16)
})

it('uses warehouses on industrial land and keeps them clear of the reserved strip', () => {
  const scene = new T.Group()
  const land = regionalCover(scene, new Uint8Array(coverBytes).fill(170), heights, (x) =>
    Math.abs(x) < 300 ? 0 : 5,
  )
  land.update(0, 0, false)
  const meshes = scene.children[0].children as T.InstancedMesh[]
  expect(meshes.slice(0, 4).every((m) => m.count === 0)).toBe(true)
  expect(meshes[5].count).toBeGreaterThan(0)
  const halls = meshes[4]
  expect(halls.count).toBeGreaterThan(20)
  const pose = new T.Matrix4()
  for (let i = 0; i < halls.count; i++) {
    halls.getMatrixAt(i, pose)
    expect(Math.abs(pose.elements[12])).toBeGreaterThanOrEqual(350)
  }
})
