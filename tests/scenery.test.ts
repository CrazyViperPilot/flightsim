import { expect, it } from 'vitest'
import { cardsPerBank, cloudLayout, cloudBudget } from '../src/world/clouds'
import { alpinePose, lapDuration } from '../src/world/tour'
import { terrainHeight } from '../src/world/height'
import { createVillage } from '../src/world/village'
import { offset } from '../src/cockpit/movingMap'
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
  const [x, y] = offset(s, 0, 0, 5)
  const runway = runwaySymbol(s, 5)
  expect(x).toBeCloseTo(runway.x * 151)
  expect(y).toBeCloseTo(runway.y * 151)
  expect(offset(s, s.x, s.z - 1852 * 2, 2)).toEqual([0, -151])
  expect(offset(s, s.x + 1852 * 40, s.z, 40)).toEqual([151, 0])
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
