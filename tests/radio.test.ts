import { expect, test } from 'vitest'
import { Radio, runwayWords } from '../src/radio'
import { airportCodes, airports, axis } from '../src/world/airports'
import { leaderAt, station } from '../src/missions/formation'

const start = { time: 0, grounded: true, gear: true, x: 0, y: 22, z: 1350, heading: 0, verticalSpeed: 0 }
const inbound = { ...start, grounded: false, z: 5500, y: 250, verticalSpeed: -4 }

function flight(fps: number) {
  const radio = new Radio('training')
  for (let i = 0; i <= 40 * fps; i++) {
    const time = i / fps
    const state =
      time < 10 ? start : time < 20 ? { ...inbound, verticalSpeed: 10 } : time < 32 ? inbound : start
    radio.step({ ...state, time })
  }
  return radio
}

test('departure, climb, approach and rollout are independent of frame rate', () => {
  const log = flight(30).log
  expect(log.map((m) => m.kind)).toEqual(['takeoff', 'depart', 'land', 'welcome'])
  for (const fps of [72, 120]) expect(flight(fps).log).toEqual(log)
})
test('scrubbing in either direction restores the active phrase only', () => {
  const r = flight(72)
  expect(r.at(22)?.kind).toBe('land')
  expect(r.at(9)).toBeUndefined()
  expect(r.at(2)?.kind).toBe('takeoff')
  expect(r.at(22)?.kind).toBe('land')
})
test('gear warning beats pending reply and landing clearance, with spacing', () => {
  const r = new Radio('training')
  for (let i = 0; i < 300; i++) {
    r.step({ ...inbound, time: i / 10, gear: false, y: i < 15 ? 220 : 70, z: i < 15 ? 5000 : 2000 })
    if (i === 12) r.reply()
  }
  expect(r.log.map((m) => m.kind)).toEqual(['land', 'around'])
  expect(r.log[1].time - r.log[0].time).toBeGreaterThanOrEqual(5)
})
test('taxi and optional readback only once', () => {
  const r = new Radio('training')
  for (let i = 0; i < 240; i++) {
    r.step({ ...start, x: 191, time: i / 10 })
    if (i === 20 || i === 21) r.reply()
  }
  expect(r.log.map((m) => m.kind)).toEqual(['taxi', 'roger'])
})
test('both ends of every German runway, including parallel runways', () => {
  expect(runwayWords('07L')).toEqual(['0', '7', 'left'])
  expect(runwayWords('25R')).toEqual(['2', '5', 'right'])
  expect(airportCodes.length).toBe(29)
  for (const code of airportCodes)
    for (const strip of airports[code].strips) {
      for (const reverse of [false, true]) {
        const [x, z] = reverse ? strip.finish : strip.start
        const heading = axis(strip).heading + (reverse ? Math.PI : 0)
        const r = new Radio('germany')
        r.step({ ...start, x, z, heading, time: 1 })
        expect(r.log[0]?.text).toContain(reverse ? strip.high : strip.low)
      }
    }
})
test('formation calls and range events use mission data', () => {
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
  const events = [{ type: 'hit', time: 18 }]
  for (let time = 0; time <= 40; time += 0.25)
    r.step(time < 10 ? { ...start, time } : { ...inbound, time, z: -3100 }, events, time >= 20)
  expect(r.log.map((m) => m.kind)).toEqual(['takeoff', 'depart', 'range', 'hit', 'clear'])
  expect(r.log.at(-1)!.time).toBeGreaterThan(21)
})

test('no repeat departure or arrival call on a long rollout', () => {
  const r = flight(72)
  for (let time = 41; time <= 150; time++) r.step({ ...start, time })
  expect(r.log.slice(4).map((m) => m.kind)).toEqual(['traffic'])
})
