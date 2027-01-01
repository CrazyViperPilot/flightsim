import { describe, expect, it } from 'vitest'
import { displayClock } from '../src/render/motion'

// Mulberry32 with a fixed seed keeps the timer jitter repeatable.
function seeded(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
interface State {
  time: number
  x: number
}
const blend = (a: State, b: State, f: number) => ({
  time: a.time + (b.time - a.time) * f,
  x: a.x + (b.x - a.x) * f,
})
// Arrival times in ms of the 120 Hz states from the worker. Its 8 ms timer
// drifts against the 8.33 ms step, so now and then one message carries two steps.
function arrivals(seconds: number, jitter: number, from = 0, start = 0) {
  const random = seeded(7)
  const out: { at: number; state: State }[] = []
  let at = start,
    steps = 0,
    pending = 0
  for (let n = 1; n * 8 < seconds * 1000; n++) {
    const next = Math.max(at + 0.1, start + n * 8 + random() * jitter)
    pending += next - at
    at = next
    const due = Math.floor(pending / (1000 / 120))
    if (!due) continue
    pending -= (due * 1000) / 120
    steps += due
    const time = from + steps / 120
    out.push({ at, state: { time, x: time * 200 } })
  }
  return out
}
function show(hz: number, jitter: number) {
  const clock = displayClock(blend)
  const states = arrivals(12, jitter)
  const shown: { now: number; state: State }[] = []
  for (let i = 0, f = 1; f < 11.5 * hz; f++) {
    const now = (f * 1000) / hz
    while (states[i].at <= now) clock.push(states[i].state, states[i++].at)
    const state = clock.sample(now)
    if (state) shown.push({ now, state })
  }
  return shown
}

describe('Gleichmäßige Bewegung im Bild', () => {
  for (const hz of [60, 72, 120, 144, 165])
    it('moves the same distance in every frame at ' + hz + ' Hz despite uneven arrivals', () => {
      const shown = show(hz, 3).slice(2 * hz)
      for (let i = 1; i < shown.length; i++) {
        const metres = (shown[i].state.x - shown[i - 1].state.x) * hz
        expect(Math.abs(metres / 200 - 1)).toBeLessThan(0.03)
      }
    })

  it('shows the flight at most 35 ms late', () => {
    for (const { now, state } of show(144, 3).slice(288))
      expect(now / 1000 - state.time).toBeLessThan(0.035)
  })

  it('holds the picture during a pause and resumes without a jump', () => {
    const clock = displayClock(blend)
    const first = arrivals(3, 1)
    for (const { at, state } of first) {
      clock.push(state, at)
      clock.sample(at + 1)
    }
    const end = first.at(-1)!
    const held = clock.sample(end.at + 2)!
    clock.hold()
    expect(clock.sample(end.at + 5000)!.time).toBe(held.time)
    const later = arrivals(1, 1, end.state.time, end.at + 9000)
    let last = held.time
    for (const { at, state } of later) {
      clock.push(state, at)
      const { time } = clock.sample(at + 1)!
      expect(time).toBeGreaterThanOrEqual(last)
      expect(time - last).toBeLessThan(0.03)
      last = time
    }
    expect(last).toBeGreaterThan(end.state.time + 0.9)
  })

  it('never invents states beyond the newest one and starts over with a new flight', () => {
    const clock = displayClock(blend)
    expect(clock.sample(0)).toBeUndefined()
    for (const { at, state } of arrivals(1, 1)) clock.push(state, at)
    expect(clock.sample(5000)!.time).toBeLessThanOrEqual(1)
    clock.push({ time: 0, x: 0 }, 6000)
    expect(clock.sample(6001)!.time).toBe(0)
  })
})
