import { expect, it } from 'vitest'
import { cardsPerBank, cloudBudget, cloudLayout } from '../src/world/clouds'
import { hash } from '../src/world/height'
import type { Day } from '../src/missions'

// The flat clouds of the profile Performance and of the headset. Every card is
// a transparent layer, so the area they cover on screen costs fill rate.
type Lens = { fov: number; aspect: number; pitch: number }
const desktop = { fov: 64, aspect: 16 / 9, pitch: -0.16 },
  // One eye of a Quest 3, looking ahead and up through the canopy.
  headset = { fov: 96, aspect: 0.95, pitch: 0 },
  upwards = { fov: 96, aspect: 0.95, pitch: 0.5 }

/** Mean number of cards behind a pixel, over fixed places from 200 to 9500 m. */
function covered({ fov, aspect, pitch }: Lens, mode: Day, budget: number = cloudBudget.Performance) {
  const layout = cloudLayout()
  const rows = 24,
    columns = Math.round(rows * aspect),
    half = Math.tan((fov * Math.PI) / 360),
    places = 260
  let hits = 0
  for (let i = 0; i < places; i++) {
    const height = [200, 700, 1300, 2000, 2600, 3400, 9500][i % 7]
    const yaw = hash(i, 5) * 2 * Math.PI
    const cards = layout(hash(i, 1) * 32000, height, hash(i, 2) * 32000, i, mode, budget)
    const quads = cards.map((c) => {
      // Facing the viewer, upright. The same pose as in `cloudBanks`.
      const flat = Math.hypot(c.dx, c.dz) || 1,
        d = c.distance
      return {
        normal: [c.dx / d, c.dy / d, c.dz / d],
        right: [-c.dz / flat, 0, c.dx / flat],
        up: [(-c.dx / flat) * (c.dy / d), flat / d, (-c.dz / flat) * (c.dy / d)],
        d,
        w: (c.width * (1 + 0.5 * c.grey)) / 2,
        h: (c.width * c.aspect) / 2,
      }
    })
    for (let v = 0; v < rows; v++)
      for (let u = 0; u < columns; u++) {
        const px = ((2 * (u + 0.5)) / columns - 1) * half * aspect,
          py = ((2 * (v + 0.5)) / rows - 1) * half
        const y = py * Math.cos(pitch) + Math.sin(pitch),
          forward = Math.cos(pitch) - py * Math.sin(pitch)
        const ray = [
          px * Math.cos(yaw) + forward * Math.sin(yaw),
          y,
          px * Math.sin(yaw) - forward * Math.cos(yaw),
        ]
        const dot = (a: number[]) => a[0] * ray[0] + a[1] * ray[1] + a[2] * ray[2]
        for (const q of quads) {
          const along = dot(q.normal)
          if (along <= 0) continue
          const t = q.d / along
          if (Math.abs(dot(q.right) * t) < q.w && Math.abs(dot(q.up) * t) < q.h) hits++
        }
      }
  }
  return hits / places / rows / columns
}

// Measured with this function on the former three wide cards per bank.
it.each([
  ['desktop', desktop, 'day', 36, 0.2259],
  ['desktop', desktop, 'overcast', 36, 0.3288],
  ['headset', headset, 'day', 36, 0.1647],
  ['headset', headset, 'day', 90, 0.427],
  ['headset', headset, 'overcast', 36, 0.2239],
  ['upwards', upwards, 'day', 36, 0.1692],
  ['upwards', upwards, 'day', 90, 0.4502],
  ['upwards', upwards, 'overcast', 36, 0.2175],
] as const)('covers at most a tenth more of the screen · %s', (_name, lens, mode, budget, before) => {
  const now = covered(lens, mode, budget)
  expect(now).toBeLessThanOrEqual(before * 1.1)
  // Not simply fewer clouds.
  expect(now).toBeGreaterThan(before * 0.7)
})

it('builds every bank from several rounder cards', () => {
  const cards = structuredClone(cloudLayout()(0, 1500, 0, 0, 'day', cloudBudget.Ultra))
  const banks = new Map<number, typeof cards>()
  for (const c of cards) banks.set(c.bank, [...(banks.get(c.bank) ?? []), c])
  expect(Math.max(...[...banks.values()].map((b) => b.length))).toBe(cardsPerBank)
  expect(cardsPerBank).toBeGreaterThanOrEqual(3)
  for (const c of cards) {
    // The former cards were up to 6.6 km wide and 0.28 to 0.5 times as high.
    expect(c.width).toBeLessThan(4000)
    expect(c.aspect).toBeGreaterThan(0.55)
  }
  const gap = (d: number) => d - 32000 * Math.round(d / 32000)
  for (const bank of banks.values()) {
    if (bank.length < cardsPerBank) continue
    // Each one overlaps another, so that they read as one cloud.
    for (const a of bank)
      expect(
        bank.some(
          (b) => b !== a && Math.hypot(gap(a.dx - b.dx), gap(a.dz - b.dz)) < (a.width + b.width) / 2,
        ),
      ).toBe(true)
  }
})

it('fades out cards almost overhead, which would show that they are flat', () => {
  const layout = cloudLayout()
  let high = 0,
    level = 0
  for (let i = 0; i < 400; i++) {
    const x = hash(i, 1) * 32000,
      z = hash(i, 2) * 32000
    for (const c of layout(x, 400, z, i, 'day', cloudBudget.Ultra)) {
      const angle = (Math.asin(c.dy / c.distance) * 180) / Math.PI
      expect(angle).toBeLessThan(75)
      if (angle > 65) {
        high++
        expect(c.fade).toBeLessThan(0.5)
      }
      if (angle < 45 && c.distance > 3000 && c.distance < 11000) {
        level++
        expect(c.fade).toBe(1)
      }
    }
  }
  expect(high).toBeGreaterThan(20)
  expect(level).toBeGreaterThan(1000)
})
