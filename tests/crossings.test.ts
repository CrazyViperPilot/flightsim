import { expect, it } from 'vitest'
import * as T from 'three'
import { crossings, roadLine, type Crossing } from '../src/world/crossings'
import { profile, riverBridges } from '../src/world/riverBridges'
import { sampleCount } from '../src/world/germany'
import { depart } from '../src/world/airports'
import { sites } from '../src/world/citySites'

const centre = { x: 0, z: 0 }
const flat = new Uint16Array(sampleCount).fill(60)
const span: Crossing = { a: { x: -160, z: 0 }, b: { x: 160, z: 0 }, length: 320, width: 34 }

it('follows the same curved road as the terrain and detects both shores', () => {
  const road = roadLine(new Uint16Array([24980, 32000, 25000, 32000, 25020, 32020]))
  expect(road[0]).toEqual({ x: -320, z: 0 })
  expect(road.at(-1)).toEqual({ x: 320, z: 320 })
  const bridges = crossings(road, 19, centre, (x) => Math.abs(x + 190) < 30)
  expect(bridges).toHaveLength(1)
  expect(bridges[0].a.x).toBeLessThanOrEqual(-220)
  expect(bridges[0].b.x).toBeGreaterThanOrEqual(-160)
  expect(bridges[0].b.z).toBeGreaterThan(0)
  expect(crossings(road, 19, centre, (x) => x < 0)).toEqual([])
  expect(crossings(road, 19, centre, (x) => x > 0)).toEqual([])
  expect(crossings(road, 19, centre, (x) => (x < 0 ? undefined : x < 100))).toEqual([])
})

it('leaves runways, the Elbtunnel and the modelled city centres free', () => {
  for (const p of [depart('EDDM'), { x: -40713, z: -260356 }, sites.Berlin]) {
    const road = [
      { x: p.x - 240, z: p.z },
      { x: p.x + 240, z: p.z },
    ]
    expect(crossings(road, 34, p, (x) => Math.abs(x - p.x) < 110)).toEqual([])
  }
})

it('meets both banks, keeps approaches clear and replays traffic after a tile change', () => {
  const s = profile(span, flat)!
  for (const side of [-1, 1]) {
    expect(s.at(side * s.end)).toBeCloseTo(60.15)
    expect(s.at(side * s.half)).toBe(s.deck)
  }
  expect(s.deck).toBeGreaterThan(70)
  const root = new T.Group()
  const layer = riverBridges(root, flat)
  const [deck, cars] = root.children as T.InstancedMesh[]
  layer.refresh([span], 0, 0)
  expect(layer.blocked(0, 0)).toBe(true)
  expect(layer.blocked(0, 40)).toBe(false)
  const firstCar = () => new T.Matrix4().fromArray(cars.instanceMatrix.array).elements[12]
  layer.update(0, 0, 10)
  expect(deck.count).toBeGreaterThan(50)
  expect(cars.count).toBeGreaterThan(0)
  const x = firstCar()
  layer.update(0, 0, 11)
  expect(firstCar()).not.toBe(x)
  layer.refresh([span], 4000, 0)
  layer.update(0, 0, 10)
  expect(firstCar() + 4000).toBeCloseTo(x, 3)
  layer.refresh([], 4000, 0)
  layer.update(0, 0, 10)
  expect(cars.count + deck.count).toBe(0)
})
