import { expect, test } from 'vitest'
import { Euler, Quaternion, Vector3 } from 'three'
import { ReplayClock } from '../src/replayClock'
import { ReplayCamera, shotAt } from '../src/replayCamera'
import type { FlightState } from '../src/contracts'

test('trimmed recording, speed, pause, seeks, end and restart', () => {
  const clock = new ReplayClock(42, 52)
  expect(clock.tick(100)).toBe(42)
  for (const speed of [0.25, 0.5, 1, 2]) {
    clock.seek(42, 100)
    clock.rate(speed, 100)
    expect(clock.tick(1100)).toBe(42 + speed)
  }
  clock.toggle(1100)
  expect(clock.tick(5000)).toBe(44)
  clock.seek(51, 5000)
  clock.seek(-1, 5000)
  expect(clock.tick(5100)).toBe(42)
  clock.toggle(5100)
  expect(clock.tick(11000)).toBe(52)
  expect(clock.playing).toBe(false)
  clock.toggle(13000)
  expect(clock.tick(13500)).toBe(43)
})

const loop = Array.from({ length: 101 }, (_, i) => {
  const a = ((i - 0.5) * Math.PI) / 50
  const e = new Euler().setFromQuaternion(new Quaternion().setFromEuler(new Euler(a, 0, 0)), 'YXZ')
  return {
    time: 20 + i / 10,
    x: 0,
    y: 2 + 200 * (1 - Math.cos(a)),
    z: -200 * Math.sin(a),
    pitch: e.x,
    heading: -e.y,
    roll: -e.z,
  } as FlightState
})
test('cuts and fixed flyby use recording time after arbitrary seeks', () => {
  const camera = new ReplayCamera(loop, () => 0)
  expect(shotAt(0)).not.toBe(shotAt(5))
  camera.sample(26, 'auto')
  const q = camera.rotation.clone(),
    p = camera.offset.clone()
  camera.sample(21, 'wing')
  camera.sample(26, 'auto')
  expect(camera.rotation.angleTo(q)).toBeLessThan(1e-6)
  expect(camera.offset.distanceTo(p)).toBeLessThan(1e-6)
  const world = (t: number) => {
    const s = camera.sample(t, 'pass')
    return new Vector3(s.x, s.y, s.z).add(camera.offset)
  }
  expect(world(21).distanceTo(world(23))).toBeLessThan(1e-6)
})
test('clearance, water and continuous orientation through both verticals', () => {
  const camera = new ReplayCamera(loop, (x) => (x > 0 ? 4 : -20))
  for (const mode of ['follow', 'front', 'wing', 'free', 'pass'] as const) {
    const last = new Quaternion(),
      offset = new Vector3()
    for (let i = 0; i < 1000; i++) {
      const s = camera.sample(20 + i / 100, mode)
      expect(s.y + camera.offset.y).toBeGreaterThanOrEqual((camera.offset.x > 0 ? 4 : 0) + 1.99)
      expect(camera.offset.length()).toBeGreaterThan(9)
      if (i && !(mode === 'pass' && i % 500 === 0)) {
        expect(last.angleTo(camera.rotation)).toBeLessThan(0.16)
        expect(offset.distanceTo(camera.offset)).toBeLessThan(2)
      }
      last.copy(camera.rotation)
      offset.copy(camera.offset)
    }
  }
})
