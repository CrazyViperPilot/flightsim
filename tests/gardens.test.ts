import { expect, it } from 'vitest'
import * as T from 'three'
import { gardenSpan, gardens, streetLamp } from '../src/world/gardens'
import { foliage } from '../src/world/foliage'
import { house } from '../src/world/settlements'

it('projects from the door to the street and keeps paving fixed under moving shadows', () => {
  const light = new T.Vector2(1, 0.75)
  const layer = gardens(light)
  const home = new T.Object3D()
  home.rotation.y = Math.PI / 2
  home.scale.set(1, 1, 1.5)
  const { data, width } = layer.map.image
  const read = (x: number, z: number, channel: number) => {
    const at = (m: number) => Math.floor(width * (0.5 + m / gardenSpan))
    return data![2 * (at(z) * width + at(x)) + channel]
  }
  const draw = () => {
    layer.reset(true)
    layer.house(home, false, 34, -1)
  }
  draw()
  for (let x = 10; x < 34; x += 2) expect(read(x, -1, 1)).toBeGreaterThan(180)
  expect(read(-18, -1, 1)).toBe(0)
  expect(read(14, 6, 0)).toBeGreaterThan(170)
  const walk = read(21, -1, 1)
  light.set(0, 0)
  draw()
  expect(read(14, 6, 0)).toBe(0)
  expect(read(21, -1, 1)).toBe(walk)
  expect(read(0, 0, 0)).toBeGreaterThan(180)
  const version = layer.map.version
  layer.reset(false)
  layer.tree(140, 90, 7, 10)
  expect(layer.active.value).toBe(0)
  expect(layer.map.version).toBe(version)
  expect(read(140, 90, 0)).toBe(0)
})

it('preserves local paving and tree shadows at kilometre boundaries', () => {
  const target = gardens(new T.Vector2(4, 3))
  const pose = new T.Object3D()
  pose.rotation.y = -0.173
  const { width, data } = target.map.image
  const snapshot = (origin: number) => {
    pose.position.set(495 - origin, 0, 10)
    target.reset(true)
    target.house(pose, false, 490 - origin, 34)
    target.tree(473 - origin, 0, 7, 15)
    const result: number[] = []
    for (let z = -40; z < 80; z += 2) {
      const offset = 2 * ((width / 2 + z / 2) * width + width / 2 + (420 - origin) / 2)
      result.push(...data!.slice(offset, offset + 160))
    }
    return result
  }
  const west = snapshot(0)
  expect(west.some((v) => v > 0)).toBe(true)
  expect(snapshot(1000)).toEqual(west)
})

it('aligns alternating lamp posts with the curved pavements on both sides of the map origin', () => {
  for (const column of [-7819, -2, -1, 0, 1, 5963])
    for (const row of [-3950, 0, 3156]) {
      const { x, z, side } = streetLamp(column, row)
      const v = z - 31 * Math.sin(x * 0.0054),
        u = x - 29 * Math.sin(v * 0.0061)
      expect(u).toBeCloseTo(column * 50 + 10, 6)
      expect(v - row * 125).toBeCloseTo(side * 4.65, 6)
      expect(streetLamp(column + 1, row).side).toBe(-side)
    }
})

it('gives both roof pitches flat outward normals and a horizontal ridge', () => {
  const { position, normal } = house().attributes
  const slopes = new Set<number>()
  for (let i = 0; i < position.count; i++) {
    if (normal.getY(i) < 0.6 || normal.getY(i) > 0.95) continue
    expect(normal.getX(i)).toBeCloseTo(0)
    expect(position.getZ(i) * normal.getZ(i)).toBeGreaterThan(-1e-5)
    slopes.add(Math.sign(normal.getZ(i)))
  }
  expect([...slopes].sort()).toEqual([-1, 1])
})

it('generates repeatable, distinct crowns within the 20-triangle tree budget', () => {
  const crown = (pine: boolean) => {
    const { geometry, material } = foliage(pine, 1, 0)
    expect(geometry.index!.count / 3).toBe(20)
    const texture = material.map as T.DataTexture
    expect(texture.generateMipmaps).toBe(true)
    return Buffer.from(texture.image.data as Uint8Array)
  }
  const oak = crown(false)
  expect(oak.equals(crown(false))).toBe(true)
  expect(oak.equals(crown(true))).toBe(false)
})
