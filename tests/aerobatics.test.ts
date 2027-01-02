import { expect, it } from 'vitest'
import { Recorder } from '../src/recording'
import { createDisplaySmoke } from '../src/render/displaySmoke'
import { Euler, Quaternion, Scene } from 'three'
import { readFile } from 'node:fs/promises'
import { JSBSimSdk } from '@0x62/jsbsim-wasm'
import { wasmBinaryUrl, wasmModuleUrl } from '@0x62/jsbsim-wasm/wasm'
import { files, initialize } from '../src/simulation/model'
import { neutral, type FlightState } from '../src/contracts'
import { Mission, missions } from '../src/missions'
import { Aerobatics, aerobaticsId } from '../src/missions/aerobatics'

const names = ['Rolle', 'Looping', 'Messerflug', 'Immelmann', 'Überflug']
const pi = Math.PI
// Generate physical rotations, then convert back to JSBSim's wrapped Euler angles.
function programme(hz: number, target = -1, quality = 1) {
  const judge = new Aerobatics()
  const e = new Euler(0, 0, 0, 'YXZ'),
    q = new Quaternion()
  let time = 0
  function fly(seconds: number, pose: (t: number) => number[]) {
    for (let i = 0; i < seconds * hz; i++) {
      const [roll, pitch, y, heading = 0, x = 0, z = -2000] = pose(i / (seconds * hz))
      q.setFromEuler(e.set(pitch, -heading, -roll))
      e.setFromQuaternion(q)
      judge.step({
        time: time++ / hz,
        roll: -e.z,
        pitch: e.x,
        heading: (-e.y + 2 * pi) % (2 * pi),
        y,
        x,
        z,
        grounded: false,
      })
    }
  }
  for (let i = 0; i < 5; i++) {
    const weak = target === i && quality === 0.5,
      abort = target === i && quality === 0
    const turn = abort ? 0.55 : 1
    const drift = weak ? 0.5 : 0
    if (i === 0) fly(4, (t) => [2 * pi * t * turn, 0, 500 + 350 * drift * t, -drift * t])
    if (i === 1)
      fly(16, (t) => [
        0,
        2 * pi * t * turn,
        500 + 600 * (1 - Math.cos(2 * pi * t * turn)) + 850 * drift * t,
        -drift * t,
        0,
        -2000 - 600 * Math.sin(2 * pi * t * turn),
      ])
    if (i === 2) fly(3, (t) => [abort ? 0.6 : weak ? 1.19 : pi / 2, 0, 500 - 150 * t * drift])
    if (i === 3) {
      fly(8, (t) => [0, pi * t, 500 + (weak ? 220 : 600) * (1 - Math.cos(pi * t)), drift * t])
      fly(2, (t) => [-pi * t * (abort ? 0.3 : 1), pi, weak ? 940 : 1700, drift])
    }
    if (i === 4)
      fly(5, (t) => [0, 0, abort ? 300 : weak ? 164 : 80, pi, weak ? 78 : 0, -1300 + 1000 * t])
    if (i === target) break
    if (i < 3) fly(1, () => [0, 0, 500])
  }
  return judge
}

it.each(names)('%s · sauber, schwach, abgebrochen', (name) => {
  const i = names.indexOf(name)
  const clean = programme(72, i),
    weak = programme(72, i, 0.5)
  expect(clean.scores[i]).toBeGreaterThanOrEqual(90)
  expect(weak.scores[i]).toBeGreaterThan(0)
  expect(weak.scores[i]).toBeLessThan(clean.scores[i])
  expect(programme(72, i, 0).scores[i]).toBe(0)
})
it('identische Einzelnoten bei 30, 72 und 120 Hz, auch in der Senkrechten', () => {
  for (let i = -1; i < 5; i++) {
    const expected = programme(120, i, 0.5).scores
    for (const hz of [30, 72]) expect(programme(hz, i, 0.5).scores).toEqual(expected)
  }
})
it('keine Rolle durch Kurven, Kurswechsel und abgebrochene Versuche, danach neuer Versuch', () => {
  const judge = new Aerobatics()
  const sample = (t: number, roll: number, heading = 0) =>
    judge.step({ time: t, x: 0, y: 500, z: 0, pitch: 0, heading, roll, grounded: false })
  for (let i = 0; i < 1800; i++) sample(i / 30, Math.sin(i / 90) * 1.1, (i / 70) % (2 * pi))
  for (let i = 0; i < 120; i++) sample(60 + i / 30, Math.sin((i * pi) / 120) * 2)
  expect(judge.scores).toEqual([0, 0, 0, 0, 0])
  for (let i = 0; i <= 120; i++) sample(64 + i / 30, (-2 * pi * i) / 120)
  expect(judge.scores[0]).toBeGreaterThan(85)
})
it('elfte Karte · Zeitablauf behält Teilerfolg und zeigt alle fünf Noten', () => {
  expect(aerobaticsId).toBe(10)
  expect(missions[10].spawn).toBe('valley')
  const m = new Mission(10)
  function tick(time: number, roll = 0) {
    return m.step({ time, roll, pitch: 0, heading: 0, x: 0, y: 500, z: 0 } as FlightState, 20)
  }
  for (let i = 0; i <= 120; i++) tick(i / 30, (2 * pi * i) / 120)
  expect(tick(179.99)).toBeUndefined()
  const result = tick(180)!
  expect(result.score).toBe(20)
  for (const name of names) expect(result.text).toContain(name)
  expect(tick(181)).toBeUndefined()
})
it('JSBSim · Rolle und Looping aus dem normalen Talstart', async () => {
  const sdk = await JSBSimSdk.create({
    moduleUrl: wasmModuleUrl,
    wasmUrl: wasmBinaryUrl,
    log: { console: false },
  })
  try {
    const model = initialize(
      sdk,
      await Promise.all(files.map((path) => readFile('public/jsbsim/' + path, 'utf8'))),
      'valley',
    )
    const c = { ...neutral(), assist: false, throttle: 1 }
    const judge = new Aerobatics()
    let s = model.read()
    for (let i = 0; i < 40 * 120 && !s.crashed; i++) {
      judge.step(s)
      if (judge.scores[1]) break
      c.roll = i < 485 ? 1 : Math.max(-1, Math.min(1, -s.roll * 0.8))
      if (i > 735) {
        c.pitch = 1
        c.roll = 0
      }
      model.step(c)
      s = model.read()
    }
    expect(s.crashed).toBe(false)
    expect(s.verticalSpeed).toBeGreaterThan(-10)
    expect(judge.scores[0]).toBeGreaterThan(0)
    expect(judge.scores[1]).toBeGreaterThan(0)
  } finally {
    sdk.destroy()
  }
}, 15000)

it('Rauch · Pause, Rücksprung, Lücken nur bei Aus, Ablauf und alte Frames', () => {
  const recorder = new Recorder()
  const scene = new Scene()
  const smoke = createDisplaySmoke(scene)
  const pose = (time: number) =>
    ({ time, x: 0, y: 500, z: -200 * time, roll: time, pitch: 0, heading: 0 }) as FlightState
  for (let i = 0; i < 2400; i++) recorder.record(pose(i / 120), i < 240 || (i >= 360 && i < 480))
  const draw = (t: number, low = false) => smoke.update(pose(t), recorder.frames, low, false)
  expect(draw(0)).toBe(false)
  expect(draw(4)).toBe(true)
  const mesh = scene.children[0] as import('three').Mesh
  const geometry = mesh.geometry
  const snapshot = () => Array.from(geometry.getAttribute('position').array)
  const start = snapshot(),
    count = geometry.drawRange.count
  expect(count).toBeGreaterThan(0)
  expect(draw(4, true)).toBe(true)
  expect(geometry.drawRange.count).toBeLessThan(count)
  expect(draw(19.5)).toBe(false)
  draw(4)
  expect(snapshot()).toEqual(start)
  expect(geometry.drawRange.count).toBe(count)
  expect(smoke.update(pose(1), [pose(0), pose(0.5)], false, false)).toBe(false)
})
