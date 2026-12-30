import { expect, it } from 'vitest'
import * as T from 'three'
import { streetRoutes, streetMotion, streetVehicles, cityTraffic } from '../src/world/cityTraffic'

it('stops at the line without teleporting when a cycle changes or replay seeks backwards', () => {
  const at = (s: number) => {
    const { cycle, advance } = streetMotion(s)
    return cycle * 115 + advance
  }
  expect(at(-0.001)).toBeCloseTo(0)
  expect(at(18)).toBe(115)
  expect(at(14)).toBe(at(17))
  expect(streetMotion(11).braking).toBe(true)
  expect(streetMotion(9).braking).toBe(false)
  for (let i = 0; i < 180; i++) {
    const step = at(i / 10 + 0.1) - at(i / 10)
    expect(step).toBeGreaterThanOrEqual(0)
    expect(step).toBeLessThan(1.151)
  }
})

it('keeps German right-hand traffic on the rotated street grid and off reserved ground', () => {
  const a = 0.42,
    c = Math.cos(a),
    s = Math.sin(a)
  const routes = streetRoutes(a, 1397, (x, z) => Math.abs(z) > 42 && Math.hypot(x - 154, z - 340) > 75)
  const flow = (time: number) => {
    const points: number[][] = []
    streetVehicles(routes, 0, 0, time, (x, z, dx, dz, seed, fade, braking) => {
      const road = Math.round(dx * c + dz * s)
        ? (z * c - x * s) * (dx * c + dz * s)
        : -(x * c + z * s) * (dz * c - dx * s)
      expect((road - 59.5) / 115).toBeCloseTo(Math.round((road - 59.5) / 115), 6)
      expect(Math.abs(z)).toBeGreaterThan(42)
      expect(Math.hypot(x - 154, z - 340)).toBeGreaterThan(75)
      points.push([x, z, seed, fade, Number(braking)])
    })
    return points
  }
  const first = flow(19.25)
  expect(first.length).toBeGreaterThan(100)
  expect(flow(25)).not.toEqual(first)
  expect(flow(19.25)).toEqual(first)
})

it('never sends perpendicular queues through one junction together', () => {
  const routes = streetRoutes(0, 51, () => true)
  let crossings = 0
  for (let step = 0; step < 180; step++) {
    const occupied = new Map<number, number>()
    streetVehicles(routes, 0, 0, step * 0.1, (x, z, dx) => {
      const i = Math.floor(x / 115),
        j = Math.floor(z / 115)
      if (Math.max(Math.abs(x - i * 115 - 57.5), Math.abs(z - j * 115 - 57.5)) > 6) return
      const axis = Math.round(Math.abs(dx)),
        key = i + 100 * j
      if (occupied.has(key) && occupied.get(key) !== axis) throw Error('Cross traffic conflict')
      occupied.set(key, axis)
      crossings++
    })
  }
  expect(crossings).toBeGreaterThan(1000)
})

it('matches ground heights, reuses car transforms for the light cones and fades at altitude', () => {
  const routes = streetRoutes(0, 17, () => true)
  const { group, cars, update } = cityTraffic({ value: 1 }, { value: 0 })
  const ground = (x: number, z: number) => 0.03 * x - 0.015 * z + 100
  update(routes, ground, 0, 155, 0, 5)
  expect(cars.count).toBeGreaterThan(100)
  expect(cars.count).toBeLessThan(cars.instanceMatrix.count)
  expect((group.children[1] as T.InstancedMesh).instanceMatrix).toBe(cars.instanceMatrix)
  const matrix = new T.Matrix4(),
    p = new T.Vector3()
  for (let i = 0; i < cars.count; i++) {
    cars.getMatrixAt(i, matrix)
    p.set(1, 0, 0).applyMatrix4(matrix)
    expect(p.y).toBeCloseTo(ground(p.x, p.z) + 0.35, 4)
  }
  update(routes, ground, 0, 1100, 0, 5)
  expect(cars.count).toBe(0)
  expect(group.visible).toBe(false)
})
