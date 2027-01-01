import { readFile } from 'node:fs/promises'
import { JSBSimSdk } from '@0x62/jsbsim-wasm'
import { wasmBinaryUrl, wasmModuleUrl } from '@0x62/jsbsim-wasm/wasm'
import { files, initialize } from '../src/simulation/model'
import { sampleState } from '../src/cockpit/inspection'
import { neutral } from '../src/contracts'
import { expect, it } from 'vitest'
import { Mission, missions } from '../src/missions'
import { formationThrottle, leaderAt, station, formationHint } from '../src/missions/formation'
import { wingmanAt } from '../src/aircraft/wingman'
import { terrainHeight } from '../src/world/height'

it('appends formation without shifting saved mission keys', () => {
  expect(missions.slice(0, 9).map((m) => m.name)).toEqual([
    'Freiflug',
    'Starttraining',
    'Landetraining',
    'Tiefflug',
    'Navigation',
    'Präzisionslandung',
    'Rolltraining',
    'Deutschland',
    'Formationsflug',
  ])
})
it('flies three minutes within the training area, smoothly turning and clearing terrain', () => {
  let prev = leaderAt(0),
    clearance = Infinity,
    peak = 0,
    speedMin = Infinity,
    speedMax = 0,
    rate = 0
  for (let i = 1; i <= 3600; i++) {
    const p = leaderAt(i / 20)
    const v = 20 * Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z)
    speedMin = Math.min(speedMin, v)
    speedMax = Math.max(speedMax, v)
    rate = Math.max(rate, 20 * Math.abs(p.roll - prev.roll), 20 * Math.abs(p.pitch - prev.pitch))
    for (const q of [p, station(p)]) {
      clearance = Math.min(
        clearance,
        q.y - Math.max(0, terrainHeight(q.x, q.z)),
        32000 - Math.abs(q.x),
        32000 - Math.abs(q.z),
      )
    }
    peak = Math.max(peak, p.y)
    prev = p
  }
  expect(clearance).toBeGreaterThan(150)
  expect(speedMin).toBeGreaterThan(145)
  expect(speedMax).toBeLessThan(180)
  expect(rate).toBeLessThan(0.12)
  expect(peak).toBeGreaterThan(1400)
  expect(leaderAt(0).heading).toBe(0)
  expect(leaderAt(90).heading).toBeGreaterThan(1)
  expect(leaderAt(180).heading).toBeLessThan(1)
})
function at(time: number, offset = 0) {
  const pos = station(leaderAt(time))
  return { ...sampleState(), ...pos, time, y: pos.y + offset }
}
it('ignores join-up and weights station error by time, even at irregular intervals', () => {
  function run(offset: number) {
    const m = new Mission(8)
    m.step(at(0, 500), 0)
    for (const t of [15, 16, 17, 18, 19, 20, 60, 120, 179.9])
      expect(m.step(at(t, offset), 0)).toBeUndefined()
    return m.step(at(180, offset), 0)!
  }
  expect(run(0).score).toBe(100)
  expect(run(20).score).toBeLessThan(100)
  expect(run(20).text).toContain('20,0 m')
  const m = new Mission(8)
  for (const t of [15, 16, 17, 18, 19, 20, 60, 120]) m.step(at(t, t - 15), 0)
  expect(m.step(at(180, 165), 0)?.text).toContain('82,5 m')
})
it('breaks off even during join-up and gives directional cues in both views', () => {
  const m = new Mission(8)
  expect(m.step({ ...at(1), ...leaderAt(1) }, 0)).toMatchObject({
    score: 0,
    title: 'Zu nah am Führungsflugzeug',
  })
  expect(m.done).toBe(true)
  expect(formationHint({ ...at(0, -8), x: -10, z: 5410 }, false)).toMatch(
    /10 m vor.*8 m hoch.*10 m rechts/,
  )
  expect(formationHint(at(0, 8), true)).toContain('↓8')
})
it('samples the same delayed path after seeking, clamps terrain and hides on landing or crash', () => {
  const frames = Array.from({ length: 31 }, (_, i) => ({
    ...at(i / 10),
    heading: 0,
    roll: 0,
    pitch: 0,
    x: 0,
    z: -16 * i,
    y: 100,
    speed: 160,
  }))
  const ground = () => 110
  const p = wingmanAt(frames[15], frames, ground)!
  expect(p.y).toBeGreaterThanOrEqual(140)
  expect(p.z).toBeGreaterThan(frames[15].z)
  expect(Math.hypot(p.x, p.z - frames[15].z)).toBeGreaterThan(20)
  wingmanAt(frames[28], frames, ground)
  expect(wingmanAt(frames[15], frames.slice(0, 16), ground)).toEqual(p)
  for (const flag of ['grounded', 'crashed'])
    expect(wingmanAt({ ...frames[15], [flag]: true }, frames, ground)).toBeUndefined()
})
it('follows heading across north without turning through south', () => {
  const a = { ...at(0), heading: 2 * Math.PI - 0.05 }
  const b = { ...at(0.1), heading: 0.05 }
  const p = wingmanAt({ ...b, time: 0.2 }, [a, b], () => 0)!
  expect(Math.cos(p.heading)).toBeCloseTo(1)
  expect(p.x).toBeCloseTo(a.x + 32)
})
it.each([true, false])('keeps the leader in view for 15 s with assist %s', async (assist) => {
  const sdk = await JSBSimSdk.create({
    moduleUrl: wasmModuleUrl,
    wasmUrl: wasmBinaryUrl,
    log: { console: false },
  })
  try {
    const model = initialize(
      sdk,
      await Promise.all(files.map((name) => readFile('public/jsbsim/' + name, 'utf8'))),
      missions[8].spawn,
    )
    const input = { ...neutral(), assist, throttle: formationThrottle }
    let maxError = 0
    for (let i = 0; i < 15 * 120; i++) {
      const s = model.read(),
        goal = station(leaderAt(s.time))
      maxError = Math.max(maxError, Math.hypot(s.x - goal.x, s.y - goal.y, s.z - goal.z))
      model.step(input)
    }
    expect(maxError).toBeLessThan(6)
  } finally {
    sdk.destroy()
  }
})
