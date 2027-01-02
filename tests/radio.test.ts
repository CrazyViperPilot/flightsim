import { expect, test } from 'vitest'
import { Radio, runwayWords } from '../src/radio'
import clips from '../src/radio/clips.json'
import { airportCodes, airports, axis, depart } from '../src/world/airports'
import { leaderAt, station } from '../src/missions/formation'

const runway36 = {
  time: 0,
  grounded: true,
  gear: true,
  x: 0,
  y: 22,
  z: 1350,
  heading: 0,
  verticalSpeed: 0,
  speed: 0,
}
const apron = { ...runway36, x: 191, z: 1225, heading: (3 * Math.PI) / 2 }
const holdShort = { ...runway36, x: 93, z: 1320, heading: (3 * Math.PI) / 2 }
const vacated = { ...runway36, x: 95, z: 900, heading: Math.PI / 2 }
const inbound = { ...runway36, grounded: false, z: 5500, y: 250, verticalSpeed: -4, speed: 85 }
const climb = { ...inbound, z: -400, y: 320, verticalSpeed: 12, gear: false, speed: 150 }
const cruiseFar = { ...climb, x: 16000, y: 1800, z: -14000, verticalSpeed: 0, speed: 200 }

function stepRange(
  radio: Radio,
  from: number,
  to: number,
  fps: number,
  stateAt: (t: number) => typeof runway36,
  onTick?: (t: number) => void,
) {
  const start = Math.round(from * fps)
  const end = Math.round(to * fps)
  for (let i = start; i <= end; i++) {
    const time = i / fps
    radio.step({ ...stateAt(time), time })
    onTick?.(time)
  }
}

function autoFlight(fps: number) {
  const radio = new Radio('training')
  stepRange(radio, 0, 74, fps, (t) =>
    t < 24 ? runway36 : t < 34 ? climb : t < 60 ? inbound : runway36,
  )
  return radio
}

function procedureFlight(fps: number) {
  const radio = new Radio('training')
  // Full loop: apron -> taxi -> hold short -> takeoff -> climb -> approach -> land -> vacate -> apron.
  stepRange(
    radio,
    0,
    120,
    fps,
    (t) => {
      if (t < 15) return apron
      if (t < 42) return holdShort
      if (t < 46) return runway36
      if (t < 58) return climb
      if (t < 96) return inbound
      if (t < 106) return runway36
      return vacated
    },
    (t) => {
      // Trigger single-button radio at fixed simulation times (independent of fps).
      const triggers = [1, 8, 16, 23, 35, 60, 67, 82, 108]
      for (const at of triggers) {
        if (Math.abs(t - at) < 0.5 / fps) radio.transmit()
      }
    },
  )
  return radio
}

test('flight without any pilot requests still receives delayed automatic clearances at 30, 72 and 120 FPS', () => {
  const r30 = autoFlight(30)
  const log = r30.log
  expect(log.map((m) => m.kind)).toEqual(['takeoff', 'depart', 'land', 'welcome'])
  // Automatic takeoff clearance leaves ample room for the pilot to ask first.
  expect(log[0].time).toBeGreaterThanOrEqual(16)
  expect(log[0].time).toBeLessThanOrEqual(20)
  // Automatic landing clearance also waits after entering approach.
  expect(log[2].time).toBeGreaterThanOrEqual(42)
  expect(log[2].time).toBeLessThan(54)
  for (const fps of [72, 120]) expect(autoFlight(fps).log).toEqual(log)
})

test('full procedure from apron to runway vacated with prompts, 1-2s replies, readbacks and FPS invariance', () => {
  const r30 = procedureFlight(30)
  const kinds = r30.log.map((m) => m.kind)
  expect(kinds).toContain('reqTaxi')
  expect(kinds).toContain('taxi')
  expect(kinds).toContain('rbTaxi')
  expect(kinds).toContain('reqTakeoff')
  expect(kinds).toContain('takeoff')
  expect(kinds).toContain('depart')
  expect(kinds).toContain('reqLand')
  expect(kinds).toContain('land')
  expect(kinds).toContain('welcome')
  expect(kinds).toContain('reqVacate')
  expect(kinds).toContain('vacatedAck')

  // Every pilot request gets a Tower reply after 1.0 to 2.0 s pause once the pilot stops speaking.
  for (let i = 0; i < r30.log.length - 1; i++) {
    const req = r30.log[i]
    if (!req.kind.startsWith('req')) continue
    const reply = r30.log[i + 1]
    const pause = reply.time - (req.time + req.duration)
    expect(pause).toBeGreaterThanOrEqual(0.95)
    expect(pause).toBeLessThanOrEqual(2.05)
    expect(reply.text).toContain('Tower')
  }

  // Exact same timeline at 30, 72 and 120 FPS.
  for (const fps of [72, 120]) expect(procedureFlight(fps).log).toEqual(r30.log)

  // Every clip referenced in the log exists in clips.json.
  for (const m of r30.log) {
    expect(m.clips.length).toBeGreaterThan(0)
    for (const c of m.clips) expect(clips).toHaveProperty(c)
  }
})

test('prompt text reflects current situation before pressing U and switches to readback for open clearances', () => {
  const r = new Radio('training')
  r.step({ ...apron, time: 0.1 })
  expect(r.prompt()?.label).toContain('Rollfreigabe')
  expect(r.prompt()?.kind).toBe('reqTaxi')

  // Send taxi request and wait for Tower reply.
  expect(r.transmit()).toBe(true)
  stepRange(r, 0.2, 8, 10, () => apron)
  expect(r.log.map((m) => m.kind)).toEqual(['reqTaxi', 'taxi'])
  expect(r.prompt()?.kind).toBe('rbTaxi')
  expect(r.prompt()?.label).toContain('bestätigen')

  // Read back taxi clearance.
  expect(r.transmit()).toBe(true)
  stepRange(r, 8.1, 13, 10, () => apron)
  expect(r.log.at(-1)?.kind).toBe('rbTaxi')
  expect(r.log.at(-1)?.text).toContain('36')

  // At hold-short, prompt asks for takeoff clearance.
  r.step({ ...holdShort, time: 14 })
  expect(r.prompt()?.kind).toBe('reqTakeoff')
  expect(r.prompt()?.label).toContain('Startfreigabe')
})

test('deterministic hold and continue approach follow-ups arrive within 15 seconds', () => {
  // Search deterministic request times (same fixed default seed) that trigger hold and continue.
  let holdCase: { holdTime: number; clearTime: number; log: ReturnType<Radio['log']['slice']> } | undefined
  let contCase: { contTime: number; clearTime: number; log: ReturnType<Radio['log']['slice']> } | undefined

  for (let reqAt = 0.2; reqAt <= 4.5 && !holdCase; reqAt = Math.round((reqAt + 0.1) * 10) / 10) {
    const r = new Radio('training')
    stepRange(
      r,
      0,
      25,
      10,
      () => runway36,
      (t) => {
        if (Math.abs(t - reqAt) < 0.05) r.transmit()
      },
    )
    const hold = r.log.find((m) => m.kind === 'hold')
    const takeoff = r.log.find((m) => m.kind === 'takeoff')
    if (hold && takeoff) {
      // Must be deterministic on replay with identical inputs.
      const r2 = new Radio('training')
      stepRange(
        r2,
        0,
        25,
        10,
        () => runway36,
        (t) => {
          if (Math.abs(t - reqAt) < 0.05) r2.transmit()
        },
      )
      expect(r2.log).toEqual(r.log)
      holdCase = { holdTime: hold.time, clearTime: takeoff.time, log: r.log }
    }
  }
  expect(holdCase).toBeDefined()
  expect(holdCase!.clearTime - holdCase!.holdTime).toBeGreaterThan(2)
  expect(holdCase!.clearTime - holdCase!.holdTime).toBeLessThanOrEqual(15)

  // Reading back a hold instruction does not prevent or delay the follow-up takeoff past 15 s.
  let holdReadbackOk = false
  for (let reqAt = 0.2; reqAt <= 4.5 && !holdReadbackOk; reqAt = Math.round((reqAt + 0.1) * 10) / 10) {
    const r = new Radio('training')
    let readBackSent = false
    stepRange(
      r,
      0,
      25,
      10,
      () => runway36,
      (t) => {
        if (Math.abs(t - reqAt) < 0.05) r.transmit()
        if (!readBackSent && r.prompt()?.kind === 'rbHold') {
          readBackSent = r.transmit()
        }
      },
    )
    const hold = r.log.find((m) => m.kind === 'hold')
    const rbHold = r.log.find((m) => m.kind === 'rbHold')
    const takeoff = r.log.find((m) => m.kind === 'takeoff')
    if (hold && rbHold && takeoff) {
      expect(takeoff.time - hold.time).toBeLessThanOrEqual(15)
      holdReadbackOk = true
    }
  }
  expect(holdReadbackOk).toBe(true)

  for (let reqAt = 0.2; reqAt <= 4.5 && !contCase; reqAt = Math.round((reqAt + 0.1) * 10) / 10) {
    const r = new Radio('training')
    stepRange(
      r,
      0,
      25,
      10,
      () => inbound,
      (t) => {
        if (Math.abs(t - reqAt) < 0.05) r.transmit()
      },
    )
    const cont = r.log.find((m) => m.kind === 'cont')
    const land = r.log.find((m) => m.kind === 'land')
    if (cont && land) {
      const r2 = new Radio('training')
      stepRange(
        r2,
        0,
        25,
        10,
        () => inbound,
        (t) => {
          if (Math.abs(t - reqAt) < 0.05) r2.transmit()
        },
      )
      expect(r2.log).toEqual(r.log)
      contCase = { contTime: cont.time, clearTime: land.time, log: r.log }
    }
  }
  expect(contCase).toBeDefined()
  expect(contCase!.clearTime - contCase!.contTime).toBeGreaterThan(2)
  expect(contCase!.clearTime - contCase!.contTime).toBeLessThanOrEqual(15)
})

test('low pass request with gear up is cleared with runway and suppresses gear warning during approved pass', () => {
  const r = new Radio('training')
  const lowPassState = { ...inbound, gear: false, z: 4200, y: 180, verticalSpeed: -1 }
  r.step({ ...lowPassState, time: 0.1 })
  expect(r.prompt()?.kind).toBe('reqLowPass')
  expect(r.prompt()?.label).toContain('Überflug')
  expect(r.transmit()).toBe(true)

  // Fly closer and lower over the runway after clearance.
  stepRange(r, 0.2, 26, 10, (t) =>
    t < 20 ? lowPassState : { ...lowPassState, z: 1600, y: 70 },
  )
  const kinds = r.log.map((m) => m.kind)
  expect(kinds).toContain('reqLowPass')
  expect(kinds).toContain('lowpass')
  expect(kinds).not.toContain('around')
  expect(r.log.find((m) => m.kind === 'lowpass')?.text).toContain('36')
})

test('go-around allows a fresh landing clearance on the next approach', () => {
  const r = new Radio('training')
  // First approach: cleared to land, then climb out (go-around), then re-approach and request landing again.
  stepRange(
    r,
    0,
    55,
    10,
    (t) => {
      if (t < 20) return inbound
      if (t < 30) return climb
      return inbound
    },
    (t) => {
      if (Math.abs(t - 0.5) < 0.05) r.transmit()
      if (Math.abs(t - 31) < 0.05) r.transmit()
    },
  )
  const landClearances = r.log.filter((m) => m.kind === 'land')
  expect(landClearances.length).toBe(2)

  // Also after a Tower go-around warning (gear up), climbing out and re-approaching with gear down allows landing clearance.
  const r2 = new Radio('training')
  stepRange(
    r2,
    0,
    45,
    10,
    (t) => {
      if (t < 8) return { ...inbound, gear: false, z: 2000, y: 70 }
      if (t < 18) return climb
      return inbound
    },
    (t) => {
      if (Math.abs(t - 19) < 0.05) r2.transmit()
    },
  )
  expect(r2.log.map((m) => m.kind)).toContain('around')
  expect(r2.log.map((m) => m.kind)).toContain('reqLand')
  expect(r2.log.map((m) => m.kind)).toContain('land')
})

test('second takeoff after landing is possible both from runway and after vacating', () => {
  // Path 1: Land, stop on runway, request second takeoff.
  const r1 = autoFlight(10)
  // After welcome finishes (~65 s), prompt on runway allows requesting a second takeoff.
  stepRange(r1, 75, 78, 10, () => runway36)
  expect(r1.prompt()?.kind).toBe('reqTakeoff')
  expect(r1.transmit()).toBe(true)
  stepRange(r1, 78.1, 106, 10, (t) => (t < 100 ? runway36 : climb))
  expect(r1.log.filter((m) => m.kind === 'takeoff').length).toBe(2)
  expect(r1.log.filter((m) => m.kind === 'depart').length).toBe(2)

  // Path 2: Land, vacate runway, report vacated, return to runway, get second takeoff.
  const r2 = autoFlight(10)
  stepRange(r2, 75, 76, 10, () => vacated)
  expect(r2.prompt()?.kind).toBe('reqVacate')
  expect(r2.transmit()).toBe(true)
  stepRange(r2, 76.1, 86, 10, () => vacated)
  expect(r2.log.map((m) => m.kind)).toContain('vacatedAck')
  stepRange(r2, 87, 88, 10, () => runway36)
  expect(r2.prompt()?.kind).toBe('reqTakeoff')
  expect(r2.transmit()).toBe(true)
  stepRange(r2, 88.1, 115, 10, (t) => (t < 110 ? runway36 : climb))
  expect(r2.log.filter((m) => m.kind === 'takeoff').length).toBe(2)
})

test('un-cleared takeoff and landing give at most one clearance notice per flight across 30, 72 and 120 FPS', () => {
  const noticeCount = (r: Radio) =>
    r.log.filter((m) => m.kind === 'noticeTakeoff' || m.kind === 'noticeLand').length

  function unclearedTakeoffThenLand(fps: number) {
    const r = new Radio('training')
    // Immediate takeoff at t=2s before automatic clearance and without requesting.
    stepRange(r, 0, 12, fps, (t) => (t < 2 ? runway36 : climb))
    // Later fast un-cleared landing (touches down at t=14s before auto landing clearance).
    stepRange(r, 12.1, 24, fps, (t) => (t < 14 ? { ...inbound, z: 1800, y: 80 } : runway36))
    return r
  }

  const r1 = unclearedTakeoffThenLand(30)
  expect(r1.log.map((m) => m.kind)).toEqual(['noticeTakeoff', 'welcome'])
  expect(noticeCount(r1)).toBe(1)
  for (const fps of [72, 120]) expect(unclearedTakeoffThenLand(fps).log).toEqual(r1.log)

  // Separate flight: cleared takeoff, then two un-cleared landings (and an un-cleared second takeoff).
  const r2 = new Radio('training')
  stepRange(r2, 0, 26, 10, (t) => (t < 22 ? runway36 : climb))
  expect(r2.log.map((m) => m.kind)).toEqual(['takeoff', 'depart'])
  // First un-cleared landing triggers noticeLand once.
  stepRange(r2, 26.1, 38, 10, (t) => (t < 28 ? { ...inbound, z: 1800, y: 80 } : runway36))
  expect(r2.log.at(-1)?.kind).toBe('noticeLand')
  expect(noticeCount(r2)).toBe(1)
  // Second un-cleared takeoff (past 25 s depart cooldown) and second un-cleared landing must NOT trigger another notice.
  stepRange(r2, 38.1, 85, 10, (t) =>
    t < 50 ? runway36 : t < 60 ? climb : t < 72 ? { ...inbound, z: 1800, y: 80 } : runway36,
  )
  expect(noticeCount(r2)).toBe(1)
  expect(r2.log.map((m) => m.kind)).not.toContain('noticeTakeoff')
  expect(r2.log.filter((m) => m.kind === 'noticeLand').length).toBe(1)
  expect(r2.log.filter((m) => m.kind === 'depart').length).toBe(2)
  expect(r2.log.filter((m) => m.kind === 'welcome').length).toBe(1)
})

test('wrong request at the wrong time is ignored cleanly', () => {
  const r = new Radio('training')
  // High cruise far away from any airport: no prompt, transmit returns false.
  stepRange(r, 0, 5, 10, () => cruiseFar)
  expect(r.prompt()).toBeUndefined()
  expect(r.transmit()).toBe(false)
  stepRange(r, 5.1, 10, 10, () => cruiseFar)
  expect(r.log).toEqual([])

  // On apron: only taxi makes sense, not takeoff; spamming transmit while waiting does not duplicate.
  const r2 = new Radio('training')
  r2.step({ ...apron, time: 0.1 })
  expect(r2.prompt()?.kind).toBe('reqTaxi')
  expect(r2.transmit()).toBe(true)
  // Immediate second press before reply must be ignored.
  expect(r2.prompt()).toBeUndefined()
  expect(r2.transmit()).toBe(false)
  stepRange(r2, 0.2, 10, 10, () => apron)
  expect(r2.log.filter((m) => m.kind === 'reqTaxi').length).toBe(1)
  // Read back taxi clearance, then pressing U again on apron (far from hold-short) does nothing.
  expect(r2.transmit()).toBe(true)
  stepRange(r2, 10.1, 16, 10, () => apron)
  expect(r2.prompt()).toBeUndefined()
  expect(r2.transmit()).toBe(false)
  expect(r2.log.map((m) => m.kind)).toEqual(['reqTaxi', 'taxi', 'rbTaxi'])
})

test('scrubbing in either direction restores pilot requests, tower answers and silence accurately', () => {
  const r = procedureFlight(72)
  const req = r.log.find((m) => m.kind === 'reqTaxi')!
  const taxi = r.log.find((m) => m.kind === 'taxi')!
  const land = r.log.find((m) => m.kind === 'land')!
  const vacate = r.log.find((m) => m.kind === 'reqVacate')!

  expect(r.at(vacate.time + 0.5)?.kind).toBe('reqVacate')
  expect(r.at(req.time + 0.5)?.kind).toBe('reqTaxi')
  expect(r.at(req.time + req.duration + 0.5)).toBeUndefined()
  expect(r.at(taxi.time + 0.5)?.kind).toBe('taxi')
  expect(r.at(land.time + 0.5)?.kind).toBe('land')
  expect(r.at(req.time + 0.5)?.kind).toBe('reqTaxi')
})

test('gear warning beats pending readback and landing clearance, with spacing', () => {
  const r = new Radio('training')
  stepRange(
    r,
    0,
    30,
    10,
    (t) => ({
      ...inbound,
      gear: false,
      y: t < 12 ? 220 : 70,
      z: t < 12 ? 5000 : 2000,
    }),
    (t) => {
      if (Math.abs(t - 11) < 0.05) r.reply()
    },
  )
  expect(r.log.map((m) => m.kind)).toEqual(['land', 'around'])
  expect(r.log[1].time - r.log[0].time).toBeGreaterThanOrEqual(4)
})

test('both ends of every German runway and apron, including parallel runways', () => {
  expect(runwayWords('07L')).toEqual(['0', '7', 'left'])
  expect(runwayWords('25R')).toEqual(['2', '5', 'right'])
  expect(airportCodes.length).toBe(29)
  for (const code of airportCodes) {
    const dep = depart(code, true)
    const rApron = new Radio('germany')
    rApron.step({
      ...runway36,
      x: dep.x,
      z: dep.z,
      y: airports[code].height + 2,
      heading: ((dep.heading ?? 0) * Math.PI) / 180,
      time: 0.1,
    })
    expect(rApron.prompt()?.kind).toBe('reqTaxi')
    expect(rApron.prompt()?.runway).toBe(airports[code].strips[0].low)

    for (const strip of airports[code].strips) {
      for (const reverse of [false, true]) {
        const [x, z] = reverse ? strip.finish : strip.start
        const heading = axis(strip).heading + (reverse ? Math.PI : 0)
        const expected = reverse ? strip.high : strip.low
        const r = new Radio('germany')
        r.step({ ...runway36, x, z, y: airports[code].height + 2, heading, time: 0.1 })
        expect(r.prompt()?.kind).toBe('reqTakeoff')
        expect(r.prompt()?.runway).toBe(expected)
      }
    }
  }
})

test('formation calls and range events remain unchanged', () => {
  const r = new Radio('formation')
  for (let time = 0; time <= 180; time++) {
    const p = leaderAt(time)
    r.step({ ...inbound, ...(time >= 10 && time < 20 ? { ...p, y: p.y - 24 } : station(p)), time })
  }
  expect(r.log.map((m) => m.kind)).toEqual(['position', 'close', 'position', 'end'])
  const range = new Radio('range')
  const events = [{ type: 'hit', time: 8 }]
  for (let time = 0; time <= 20; time++) range.step({ ...inbound, time }, events, time === 20)
  expect(range.log.map((m) => m.kind)).toEqual(['range', 'hit', 'clear'])
})

test('armed free flight retains tower and reads range events until the last target', () => {
  const r = new Radio('training')
  const events = [{ type: 'hit', time: 36 }]
  for (let time = 0; time <= 60; time += 0.25)
    r.step(time < 24 ? { ...runway36, time } : { ...inbound, time, z: -3100 }, events, time >= 38)
  expect(r.log.map((m) => m.kind)).toEqual(['takeoff', 'depart', 'range', 'hit', 'clear'])
  expect(r.log.at(-1)!.time).toBeGreaterThan(38)
})

test('no repeat departure or arrival call on a long rollout without pilot request', () => {
  const r = autoFlight(72)
  for (let time = 75; time <= 170; time++) r.step({ ...runway36, time })
  expect(r.log.slice(4).map((m) => m.kind)).toEqual(['traffic'])
})
