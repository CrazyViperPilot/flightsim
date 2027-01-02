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
  for (let i = 0; i < 600; i++) sample(i / 30, Math.sin(i / 90) * 1.1, (i / 70) % (2 * pi))
  for (let i = 0; i < 120; i++) sample(20 + i / 30, Math.sin((i * pi) / 120) * 2)
  expect(judge.scores).toEqual([0, 0, 0, 0, 0])
  for (let i = 0; i <= 120; i++) sample(24 + i / 30, (-2 * pi * i) / 120)
  expect(judge.scores[0]).toBeGreaterThan(85)
})
it('überspringt eine blockierende Figur nach 35 s mit 0 Punkten, Rückmeldung und offenen Folgefiguren', () => {
  const run = (hz: number) => {
    const judge = new Aerobatics()
    const level = (t: number) => ({
      time: t,
      x: 0,
      y: 500,
      z: -2000,
      pitch: 0,
      roll: 0,
      heading: 0,
      grounded: false,
    })
    let skipHint = '',
      skipHintVr = ''
    for (let i = 0; i <= 75 * hz; i++) {
      const t = i / hz
      const pose = t >= 70 && t <= 73 ? { ...level(t), roll: pi / 2 } : level(t)
      judge.step(pose)
      if (Math.abs(t - 70.5) < 0.6 / hz) {
        skipHint = judge.hint(pose, false, false)
        skipHintVr = judge.hint(pose, false, true)
      }
    }
    return { scores: [...judge.scores], breakdown: judge.breakdown, skipHint, skipHintVr }
  }
  const r120 = run(120)
  expect(r120.scores[0]).toBe(0)
  expect(r120.scores[1]).toBe(0)
  expect(r120.scores[2]).toBeGreaterThan(85)
  expect(r120.skipHint).toContain('Looping ausgelassen')
  expect(r120.skipHintVr).toContain('Looping ausgelassen')
  expect(r120.breakdown).toContain('Rolle 0 · Looping 0 · Messerflug')
  for (const hz of [30, 72]) {
    const r = run(hz)
    expect(r.scores).toEqual(r120.scores)
    expect(r.breakdown).toEqual(r120.breakdown)
  }
})
it('wartet bei erkanntem Versuch über 35 s hinaus und überspringt erst nach dessen Ende', () => {
  const e = new Euler(0, 0, 0, 'YXZ'),
    q = new Quaternion()
  const makePose = (time: number, roll: number, pitch: number, y: number, z = -2000) => {
    q.setFromEuler(e.set(pitch, 0, -roll))
    e.setFromQuaternion(q)
    return {
      time,
      roll: -e.z,
      pitch: e.x,
      heading: (-e.y + 2 * pi) % (2 * pi),
      x: 0,
      y,
      z,
      grounded: false,
    }
  }
  // 1) Active roll started at 33 s completes at 37 s -> scored, NOT skipped at 35 s.
  const finishRun = (hz: number) => {
    const judge = new Aerobatics()
    for (let i = 0; i <= 38 * hz; i++) {
      const t = i / hz
      const f = t >= 33 && t <= 37 ? (t - 33) / 4 : 0
      judge.step(makePose(t, 2 * pi * f, 0, 500))
    }
    return [...judge.scores]
  }
  const finished120 = finishRun(120)
  expect(finished120[0]).toBeGreaterThan(85)
  for (const hz of [30, 72]) expect(finishRun(hz)).toEqual(finished120)

  // 2) Active loop started at 36 s (limit ~39 s) and aborted at 42 s -> NOT skipped at 40 s, skipped after abort.
  const abortRun = (hz: number) => {
    const judge = new Aerobatics()
    let hintAt40 = '',
      hintAt43 = ''
    for (let i = 0; i <= 45 * hz; i++) {
      const t = i / hz
      let pose
      if (t <= 4) {
        pose = makePose(t, (2 * pi * t) / 4, 0, 500)
      } else if (t < 36) {
        pose = makePose(t, 0, 0, 500)
      } else if (t <= 41.5) {
        const f = (t - 36) / 5.5
        pose = makePose(t, 0, pi * f, 500 + 400 * (1 - Math.cos(pi * f)))
      } else if (t <= 42.5) {
        // Half-roll upright at the top (<290° pitch rotation -> aborts the loop).
        const f = (t - 41.5) / 1
        pose = makePose(t, pi * f, pi, 1300)
      } else {
        pose = makePose(t, pi, pi, 1300)
      }
      judge.step(pose)
      if (Math.abs(t - 40) < 0.6 / hz) hintAt40 = judge.hint(pose, false, false)
      if (Math.abs(t - 43.5) < 0.6 / hz) hintAt43 = judge.hint(pose, false, false)
    }
    return { scores: [...judge.scores], hintAt40, hintAt43 }
  }
  const abort120 = abortRun(120)
  expect(abort120.scores[0]).toBeGreaterThan(85)
  expect(abort120.scores[1]).toBe(0)
  expect(abort120.hintAt40).toContain('Looping')
  expect(abort120.hintAt40).not.toContain('ausgelassen')
  expect(abort120.hintAt43).toContain('Looping ausgelassen')
  expect(abort120.hintAt43).toContain('Messerflug')
  for (const hz of [30, 72]) expect(abortRun(hz).scores).toEqual(abort120.scores)
})
it('lässt den abschließenden Überflug bis zum Ende der Zeit offen', () => {
  const judge = programme(72, 3) // Complete first 4 figures (~36 s)
  expect(judge.scores.slice(0, 4).every((n) => n > 85)).toBe(true)
  expect(judge.scores[4]).toBe(0)
  // Fly level away from the runway for 60 s (well past 35 s) on Überflug.
  for (let i = 40 * 30; i <= 100 * 30; i++) {
    const res = judge.step({
      time: i / 30,
      x: 500,
      y: 500,
      z: -2000,
      pitch: 0,
      roll: 0,
      heading: 0,
      grounded: false,
    })
    expect(res).toBeUndefined()
  }
  expect(
    judge.hint(
      { time: 100, x: 500, y: 500, z: -2000, pitch: 0, roll: 0, heading: 0, grounded: false },
      false,
      false,
    ),
  ).toContain('Überflug')
  // Now fly the pass over the runway at t = 101..106 s -> still scores and completes!
  let finalResult
  for (let i = 0; i <= 5 * 30; i++) {
    const f = i / (5 * 30)
    finalResult = judge.step({
      time: 101 + i / 30,
      x: 0,
      y: 80,
      z: -1300 + 1000 * f,
      pitch: 0,
      roll: 0,
      heading: pi,
      grounded: false,
    })
    if (finalResult) break
  }
  expect(finalResult?.title).toBe('Kunstflug geschafft')
  expect(judge.scores[4]).toBeGreaterThan(85)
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
it('JSBSim · alle fünf Figuren ab Talstart mit normalen Steuereingaben', async () => {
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
    const fps30 = new Aerobatics(),
      fps72 = new Aerobatics()
    let s = model.read(),
      phase = 0,
      when = 0,
      halfStart = 0
    // Same physical flight, sampled at the nearest 120 Hz physics ticks.
    let frame72 = 0
    const cap = (u: number) => Math.min(1, Math.max(-1, u))
    for (let i = 0; i < 120 * 180 && !s.crashed; i++) {
      if (i % 4 === 0) fps30.step(s)
      if (i === Math.round((frame72 * 120) / 72)) {
        fps72.step(s)
        frame72++
      }
      judge.step(s)
      const next = judge.scores.filter(Boolean).length
      if (phase !== next) {
        phase = next
        when = s.time
        if (phase === 2) expect(s.verticalSpeed).toBeGreaterThan(-10)
      }
      if (phase === 5 && s.time - when > 1 / 30) break
      const elapsed = s.time - when
      const roll = (a: number) => cap((a - s.roll) * 0.85)
      const rate = sdk.getPropertyValue('velocities/q-rad_sec')
      const climb = (v: number) => cap(((v - s.verticalSpeed) / s.speed) * 3 - rate * 1.3)
      // Full right stick for four seconds, level the wings, then pull through.
      c.roll = i < 485 ? 1 : roll(0)
      c.pitch = 0
      if (phase === 1 && i > 735) {
        c.roll = 0
        c.pitch = 1
      }
      if (phase === 2) {
        c.throttle = 0.28
        c.roll = elapsed < 2 ? roll(0) : roll(Math.PI / 2)
        c.pitch = elapsed < 2 ? climb(30) : 0
      }
      // Leave space for the descent to runway 18 before reversing course.
      if (phase === 3) {
        c.roll = roll(0)
        c.pitch = elapsed < 1 ? 0 : climb((670 - s.y) * 0.17)
        if (elapsed > 19) c.throttle = 1
        if (elapsed > 22 && !halfStart) {
          c.pitch = 1
          c.roll = 0
          if (Math.cos(s.roll) < -0.8 && s.pitch < 0.24) {
            halfStart = s.time
          }
        }
        if (halfStart) {
          c.pitch = 0
          c.roll = s.time - halfStart < 1.46 ? 1 : roll(0)
        }
      }
      if (phase === 4) {
        c.throttle = 0.06
        const heading = Math.atan2(Math.sin(s.heading - Math.PI), Math.cos(s.heading - Math.PI))
        const goal = Math.atan2(s.x, Math.max(800, -s.z - 350))
        c.roll = roll(cap((goal - heading) * 4))
        c.pitch = climb(Math.max(-125, (90 - s.y) * 0.25))
      }

      model.step(c)
      s = model.read()
    }
    expect(s.crashed).toBe(false)
    expect(phase).toBe(5)
    expect(judge.scores).toEqual([96, 92, 86, 97, 62])
    expect(fps30.scores).toEqual(judge.scores)
    expect(fps72.scores).toEqual(judge.scores)
  } finally {
    sdk.destroy()
  }
}, 30000)

it('Messerflug · Grenzen (60–120°, ±35° Nase, 45° Kurs), Ausreißer bis 0,3 s und 30/72/120 Hz', () => {
  const rad = pi / 180
  const knifeRun = (
    hz: number,
    seconds: number,
    pose: (t: number) => [bankDeg: number, pitchDeg: number, headingDeg?: number, y?: number],
  ) => {
    const judge = programme(hz, 1) // Rolle + Looping erledigt -> index === 2 (Messerflug)
    const startT = 22
    const e = new Euler(0, 0, 0, 'YXZ'),
      q = new Quaternion()
    for (let i = 0; i <= seconds * hz; i++) {
      const dt = i / hz
      const [bankDeg, pitchDeg, headingDeg = 0, y = 500] = pose(dt)
      q.setFromEuler(e.set(pitchDeg * rad, -headingDeg * rad, -bankDeg * rad))
      e.setFromQuaternion(q)
      judge.step({
        time: startT + dt,
        roll: -e.z,
        pitch: e.x,
        heading: (-e.y + 2 * pi) % (2 * pi),
        x: 0,
        y,
        z: -2000,
        grounded: false,
      })
    }
    return judge.scores[2]
  }

  const perfect = knifeRun(120, 2.5, () => [90, 0, 0, 500])
  const bank62 = knifeRun(120, 2.5, () => [62, 0, 0, 500])
  const bank118 = knifeRun(120, 2.5, () => [118, 0, 0, 500])
  const pitchUp33 = knifeRun(120, 2.5, () => [90, 33, 0, 500])
  const pitchDown33 = knifeRun(120, 2.5, () => [90, -33, 0, 500])
  const drift42 = knifeRun(120, 2.5, (t) => [90, 0, Math.min(42, (t / 1.5) * 42), 500])

  expect(perfect).toBeGreaterThanOrEqual(95)
  expect(bank62).toBeGreaterThan(0)
  expect(bank62).toBeLessThan(perfect)
  expect(bank118).toBeGreaterThan(0)
  expect(bank118).toBeLessThan(perfect)
  expect(pitchUp33).toBeGreaterThan(0)
  expect(pitchDown33).toBeGreaterThan(0)
  expect(drift42).toBeGreaterThan(0)
  expect(drift42).toBeLessThan(perfect)

  // Outside boundaries -> 0
  expect(knifeRun(120, 2.5, () => [58, 0, 0, 500])).toBe(0)
  expect(knifeRun(120, 2.5, () => [122, 0, 0, 500])).toBe(0)
  expect(knifeRun(120, 2.5, () => [90, 38, 0, 500])).toBe(0)
  expect(knifeRun(120, 2.5, () => [90, -38, 0, 500])).toBe(0)
  // Rapid continuous turn exceeding 45° within 1 s -> never holds 1.5 s within 45°.
  expect(knifeRun(120, 2.5, (t) => [90, 0, t * 55, 500])).toBe(0)

  // Smooth short outlier (below 60° for ~0.2 s <= 0.3 s) does NOT abort -> scores identically across 30/72/120 Hz!
  const shortDip = (hz: number) =>
    knifeRun(hz, 2.2, (t) => {
      // Roll down at 100°/s from 90° to 50° (0.4 s), then back up at 100°/s (0.4 s): 0.2 s spent < 60°.
      const bank = t < 0.6 || t > 1.4 ? 90 : t < 1.0 ? 90 - 100 * (t - 0.6) : 50 + 100 * (t - 1.0)
      return [bank, 0, 0, 500]
    })
  const shortDip120 = shortDip(120)
  expect(shortDip120).toBeGreaterThan(0)
  expect(shortDip120).toBeLessThan(perfect)

  // Long outlier (0.45 s > 0.3 s) DOES abort: 0.8 s valid + 0.45 s dip + 0.8 s valid -> not enough after reset!
  const longDip = knifeRun(120, 2.05, (t) => [t >= 0.8 && t < 1.25 ? 52 : 90, 0, 0, 500])
  expect(longDip).toBe(0)

  // Identical scoring across 30, 72, and 120 Hz.
  for (const hz of [30, 72]) {
    expect(knifeRun(hz, 2.5, () => [62, 0, 0, 500])).toBe(bank62)
    expect(knifeRun(hz, 2.5, (t) => [90, 0, Math.min(42, (t / 1.5) * 42), 500])).toBe(drift42)
    expect(shortDip(hz)).toBe(shortDip120)
  }
})

it('Messerflug · Live-Hinweis für Desktop und VR mit Schräglage, Korrektur und Restzeit', () => {
  const rad = pi / 180
  const makePose = (time: number, bankDeg: number, pitchDeg: number, headingDeg = 0) => ({
    time,
    x: 0,
    y: 500,
    z: -2000,
    pitch: pitchDeg * rad,
    roll: bankDeg * rad,
    heading: (((headingDeg * rad) % (2 * pi)) + 2 * pi) % (2 * pi),
    grounded: false,
  })
  const judge = programme(72, 1) // Rolle + Looping erledigt -> index === 2 (Messerflug)

  // 1) Too shallow bank -> shows current bank + "weiter rollen"
  const shallow = makePose(26, 38, 0)
  judge.step(shallow)
  const hShallow = judge.hint(shallow, false, false)
  const hShallowVr = judge.hint(shallow, false, true)
  expect(hShallow).toContain('38°')
  expect(hShallow).toContain('weiter rollen')
  expect(hShallowVr).toContain('38°')
  expect(hShallowVr).toContain('weiter rollen')
  expect(hShallowVr.length).toBeLessThanOrEqual(32)

  // 2) Nose too low -> "Nase hoch"
  const lowNose = makePose(26.2, 85, -40)
  judge.step(lowNose)
  expect(judge.hint(lowNose, false, false)).toContain('85°')
  expect(judge.hint(lowNose, false, false)).toContain('Nase hoch')
  expect(judge.hint(lowNose, false, true)).toContain('Nase hoch')
  expect(judge.hint(lowNose, false, true).length).toBeLessThanOrEqual(32)

  // 3) Nose too high -> "Nase runter"
  const highNose = makePose(26.4, 88, 40)
  judge.step(highNose)
  expect(judge.hint(highNose, false, false)).toContain('88°')
  expect(judge.hint(highNose, false, false)).toContain('Nase runter')
  expect(judge.hint(highNose, false, true)).toContain('Nase runter')
  expect(judge.hint(highNose, false, true).length).toBeLessThanOrEqual(32)

  // 4) Valid hold -> "halten" + remaining time
  let holdPose = makePose(27, 90, 0)
  for (let i = 0; i <= 24; i++) {
    holdPose = makePose(27 + i / 40, 90, 0) // 0.6 s valid hold
    judge.step(holdPose)
  }
  const hHold = judge.hint(holdPose, false, false)
  const hHoldVr = judge.hint(holdPose, false, true)
  expect(hHold).toContain('90°')
  expect(hHold).toContain('halten')
  expect(hHold).toMatch(/0,[89]|1,0/)
  expect(hHoldVr).toContain('90°')
  expect(hHoldVr).toContain('halten')
  expect(hHoldVr.length).toBeLessThanOrEqual(32)

  // 5) Heading change past 45° while pulling -> "nicht ziehen" (during 0.3 s grace)
  const pulled = makePose(27.7, 90, 0, 50)
  judge.step(pulled)
  const hPull = judge.hint(pulled, false, false)
  const hPullVr = judge.hint(pulled, false, true)
  expect(hPull).toContain('90°')
  expect(hPull).toContain('nicht ziehen')
  expect(hPullVr).toContain('90°')
  expect(hPullVr).toContain('nicht ziehen')
  expect(hPullVr.length).toBeLessThanOrEqual(32)
})

it('Messerflug · JSBSim wie an der Tastatur (60/70/80/90°, mit/ohne Nachtippen, volles Ziehen, 30/72/120 Hz)', async () => {
  const data = await Promise.all(files.map((path) => readFile('public/jsbsim/' + path, 'utf8')))
  const deg = 180 / pi

  async function flyKnifeEdge(opts: {
    releaseDeg: number
    dir?: 1 | -1
    tap?: boolean
    fullPull?: boolean
  }) {
    const sdk = await JSBSimSdk.create({
      moduleUrl: wasmModuleUrl,
      wasmUrl: wasmBinaryUrl,
      log: { console: false },
    })
    try {
      const model = initialize(sdk, data, 'valley')
      const c = { ...neutral(), assist: false, throttle: 0.42 }
      const j120 = programme(120, 1)
      const j72 = programme(72, 1)
      const j30 = programme(30, 1)
      const offset = 25
      let s = model.read()
      let releasedAt = -1
      let frame72 = 0
      const dir = opts.dir ?? 1

      for (let i = 0; i < 120 * 5 && !s.crashed; i++) {
        const sample = { ...s, time: offset + s.time }
        if (i % 4 === 0) j30.step(sample)
        if (i === Math.round((frame72 * 120) / 72)) {
          j72.step(sample)
          frame72++
        }
        j120.step(sample)
        if (j120.scores[2] > 0 && j72.scores[2] > 0 && j30.scores[2] > 0) break

        const bank = Math.abs(s.roll) * deg
        if (releasedAt < 0 && bank >= opts.releaseDeg) releasedAt = s.time
        if (releasedAt < 0) {
          c.roll = dir
          c.pitch = 0
        } else {
          const dt = s.time - releasedAt
          // Brief keyboard tap to bring a shallow 60° release closer to 90°.
          c.roll = opts.tap && dt >= 0.35 && dt < 0.55 ? dir : 0
          c.pitch = opts.fullPull ? 1 : 0
        }
        model.step(c)
        s = model.read()
      }
      expect(s.crashed).toBe(false)
      expect(j30.scores[2]).toBe(j120.scores[2])
      expect(j72.scores[2]).toBe(j120.scores[2])
      return j120.scores[2]
    } finally {
      sdk.destroy()
    }
  }

  const s60 = await flyKnifeEdge({ releaseDeg: 60 })
  const s70 = await flyKnifeEdge({ releaseDeg: 70 })
  const s80 = await flyKnifeEdge({ releaseDeg: 80 })
  const s90 = await flyKnifeEdge({ releaseDeg: 90 })
  const s80Left = await flyKnifeEdge({ releaseDeg: 80, dir: -1 })
  const s60Tap = await flyKnifeEdge({ releaseDeg: 60, tap: true })
  const s80Pull = await flyKnifeEdge({ releaseDeg: 80, fullPull: true })
  const s90Pull = await flyKnifeEdge({ releaseDeg: 90, fullPull: true })

  // All keyboard releases 60/70/80/90° succeed; closer to 90° and calmer scores higher.
  for (const score of [s60, s70, s80, s90, s80Left, s60Tap, s80Pull, s90Pull])
    expect(score).toBeGreaterThan(0)
  expect(s80).toBeGreaterThan(s60)
  expect(s70).toBeGreaterThan(s60)
  expect(s60Tap).toBeGreaterThan(s60)
  expect(s80Pull).toBeLessThan(s80)
  expect(s90Pull).toBeLessThan(s90)
}, 30000)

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
  const attrs = geometry.getAttribute('plume')
  const indices = geometry.index!
  for (let i = 0; i < count; i += 3) {
    // Every triangle stays within one wing's continuous emission period.
    const a = indices.getX(i),
      b = indices.getX(i + 2)
    if (attrs.getY(a) !== attrs.getY(b) || Math.abs(attrs.getW(a) - attrs.getW(b)) > 0.065)
      throw Error('Rauch verbindet getrennte Spuren')
  }
  expect(draw(4, true)).toBe(true)
  expect(geometry.drawRange.count).toBeLessThan(count)
  expect(draw(19.5)).toBe(false)
  draw(4)
  expect(snapshot()).toEqual(start)
  expect(geometry.drawRange.count).toBe(count)
  expect(smoke.update(pose(1), [pose(0), pose(0.5)], false, false)).toBe(false)
})

it('behält beim Kürzen des Freiflugs den Rauch vor dem ersten Kinobild', () => {
  const recorder = new Recorder()
  const scene = new Scene()
  const smoke = createDisplaySmoke(scene)
  for (let i = 0; i <= 3600; i++)
    recorder.record(
      { time: i / 16, x: 0, y: 500, z: -10 * i, heading: 0, roll: 0, pitch: 0 } as FlightState,
      true,
    )
  const first = recorder.frames[0]
  expect(first.time).toBe(300 / 16)
  expect(smoke.update(first, recorder.frames, false, false, recorder.smokeLeadIn)).toBe(true)
  expect((scene.children[0] as import('three').Mesh).geometry.drawRange.count).toBe(239 * 12)
})
