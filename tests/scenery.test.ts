import { expect, it } from 'vitest'
import { cardsPerBank, cloudLayout, cloudBudget } from '../src/world/clouds'
import { alpinePose, lapDuration } from '../src/world/tour'
import { terrainHeight } from '../src/world/height'
import { createVillage } from '../src/world/village'
import { mapView } from '../src/cockpit/scope'
import { runwaySymbol } from '../src/cockpit/avionics'

it('sorts visible clouds by depth, preserves the replay on seek and bounds the instance count', () => {
  const layout = cloudLayout()
  const at = (time: number, budget: number) => layout(110, 1500, -4700, time, 'day', budget)
  const snapshot = structuredClone(at(37, cloudBudget.Balanced))
  expect(snapshot.length).toBeGreaterThan(10)
  const most = (budget: number) => (budget / 3) * cardsPerBank
  expect(snapshot.length).toBeLessThanOrEqual(most(cloudBudget.Balanced))
  for (const [i, c] of snapshot.entries()) {
    if (i > 0) expect(c.distance).toBeLessThanOrEqual(snapshot[i - 1].distance)
    expect(c.fade).toBeGreaterThan(0)
    expect(c.fade).toBeLessThanOrEqual(1)
    expect(c.tile).toBeGreaterThanOrEqual(0)
    expect(c.tile).toBeLessThan(4)
  }
  expect(at(99, cloudBudget.Performance).length).toBeLessThanOrEqual(most(cloudBudget.Performance))
  expect(at(37, cloudBudget.Balanced)).toEqual(snapshot)
})
it('keeps the alpine orbit clear of the terrain, continuous and tangent to the aircraft heading', () => {
  for (let t = 0; t < lapDuration; t += 0.25) {
    const p = alpinePose(t),
      q = alpinePose(t + 0.001)
    expect(p.y - terrainHeight(p.x, p.z)).toBeGreaterThan(300)
    expect((q.x - p.x) * 1000).toBeCloseTo(-Math.sin(p.yaw) * 158, 2)
    expect((q.z - p.z) * 1000).toBeCloseTo(-Math.cos(p.yaw) * 158, 2)
  }
  expect(alpinePose(0).x).toBeCloseTo(alpinePose(lapDuration).x)
  expect(alpinePose(0).z).toBeCloseTo(alpinePose(lapDuration).z)
})
it('matches HSD chart north, range and runway coordinates', () => {
  const s = { x: 1250, z: 5450 }
  const north = (range: number) => mapView({ ...s, heading: 1 }, range, true, false)
  const [x, y] = north(5).project(0, 0)
  const runway = runwaySymbol(s, 5)
  expect(x).toBeCloseTo(runway.x * 151)
  expect(y).toBeCloseTo(runway.y * 151)
  const ahead = north(2).project(s.x, s.z - 1852 * 2)
  expect(ahead[0]).toBeCloseTo(0)
  expect(ahead[1]).toBeCloseTo(-151)
  const east = north(40).project(s.x + 1852 * 40, s.z)
  expect(east[0]).toBeCloseTo(151)
  expect(east[1]).toBeCloseTo(0)
})
it('switches lit windows without rebuilding the houses', () => {
  const { root, setDay } = createVillage()
  const mat = root.material
  expect(mat.emissiveIntensity).toBe(0)
  expect(
    (mat.emissiveMap!.image as { data: Uint8Array }).data.some((v, i) => i % 4 === 0 && v === 255),
  ).toBe(true)
  setDay('night')
  expect(mat.emissiveIntensity).toBeGreaterThan(1)
  setDay('day')
  expect(mat.emissiveIntensity).toBe(0)
})
