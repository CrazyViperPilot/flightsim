import { expect, it } from 'vitest'
import { Mission, valley, route } from '../src/missions'
import { Recorder } from '../src/recording'
import type { FlightState } from '../src/contracts'
const state = (x: number, y: number, z: number) =>
  ({ x, y, z, verticalSpeed: 0, crashed: false, time: 0 }) as FlightState
for (const [id, points] of [
  [3, valley],
  [4, route],
] as const)
  it('rings count in order for mission ' + id, () => {
    const m = new Mission(id)
    expect(m.step(state(...points[1]), 20)).toBeUndefined()
    expect(m.index).toBe(0)
    m.step(state(0, 400, 0), 20)
    for (const point of points.slice(0, -1)) {
      m.step(state(...point), 20)
    }
    expect(m.step(state(...points.at(-1)!), 20)?.score).toBe(100)
    expect(m.step(state(...points.at(-1)!), 20)).toBeUndefined()
  })
it('recorder caps frame samples and distinguishes missed frame intervals', () => {
  const r = new Recorder()
  const sample = state(0, 100, 0)
  for (let i = 0; i < 5000; i++) r.record({ ...sample, time: i / 10 })
  expect(r.frames.length).toBeLessThanOrEqual(3600)
  expect(r.frames.at(-1)!.time).toBeCloseTo(499.9)
  r.sample(10, 0.01, 0, 50, 100)
  expect(r.sample(1010, 0.025, 1, 50, 100)?.overBudget).toBe(1)
})
