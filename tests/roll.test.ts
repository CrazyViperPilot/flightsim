import { it, expect } from 'vitest'
import { readFile } from 'node:fs/promises'
import { JSBSimSdk } from '@0x62/jsbsim-wasm'
import { wasmBinaryUrl, wasmModuleUrl } from '@0x62/jsbsim-wasm/wasm'
import { initialize, files, stepTime } from '../src/simulation/model'
import { neutral, type ControlInput, type FlightState } from '../src/contracts'
import { sampleCount } from '../src/world/germany'

const data = Promise.all(files.map((file) => readFile('public/jsbsim/' + file, 'utf8')))

interface Flight {
  controls: ControlInput
  tick: () => number
  read: () => FlightState
  rollRate: () => number
  pitchRate: () => number
}

async function fly<T>(input: Partial<ControlInput>, check: (flight: Flight) => T) {
  const sdk = await JSBSimSdk.create({
    moduleUrl: wasmModuleUrl,
    wasmUrl: wasmBinaryUrl,
    log: { console: false },
  })
  try {
    const model = initialize(sdk, await data, 'germany', false, {
      start: { x: 0, z: 0 },
      heights: new Uint16Array(sampleCount).fill(100),
    })
    const controls = { ...neutral(), throttle: 0.42, ...input }
    const rollRate = () => sdk.getPropertyValue('velocities/p-rad_sec')
    const pitchRate = () => sdk.getPropertyValue('velocities/q-rad_sec')
    const tick = () => {
      model.step(controls)
      return rollRate()
    }
    expect(model.read().speed).toBeCloseTo(205, 2)
    const result = check({ controls, tick, read: model.read, rollRate, pitchRate })
    expect(model.read().crashed).toBe(false)
    return result
  } finally {
    sdk.destroy()
  }
}

// Integrate signed body rate p with the trapezoid rule. Euler bank wraps at ±π
// and includes pitch/yaw coupling. Interpolate only the final crossing time.
function measureTurn({ controls, tick, read, rollRate }: Flight, timeout: number) {
  const direction = Math.sign(controls.roll)
  const quarters: FlightState[] = []
  let previous = direction * rollRate()
  let angle = 0
  let peak = 0
  for (let step = 1; step <= timeout / stepTime; step++) {
    const rate = direction * tick()
    peak = Math.max(peak, rate)
    const delta = ((previous + rate) / 2) * stepTime
    previous = rate
    angle += delta
    if (angle < (quarters.length + 1) * (Math.PI / 2)) continue
    quarters.push(read())
    if (quarters.length === 4) {
      const seconds = (step - (angle - 2 * Math.PI) / delta) * stepTime
      return { seconds, meanDegSec: 360 / seconds, peakDegSec: (peak * 180) / Math.PI, quarters }
    }
  }
  throw Error('Incomplete rotation after ' + timeout + ' s')
}

function axialRoll(assist: boolean, roll: -1 | 1) {
  return fly({ assist, roll }, (flight) => {
    const start = flight.read()
    const { seconds, meanDegSec, peakDegSec, quarters } = measureTurn(flight, 4)
    const end = quarters[3]
    console.info({ roll, seconds, meanDegSec, peakDegSec, endSpeed: end.speed, deltaY: end.y - start.y })
    expect(seconds).toBeGreaterThan(2)
    expect(seconds).toBeLessThan(3.5)
    expect(peakDegSec).toBeGreaterThan(meanDegSec)
    expect(Math.abs(quarters[1].roll)).toBeGreaterThan(2.9)
    expect(Math.abs(end.roll)).toBeLessThan(0.1)
    return { seconds, quarters }
  })
}

it.each([true, false])('mirrors axial rolls at 205 m/s with assist %s', async (assist) => {
  const left = await axialRoll(assist, -1)
  const right = await axialRoll(assist, 1)
  // Compare at equal rotation, allowing for discrete 120 Hz sampling.
  expect(Math.abs(left.seconds - right.seconds)).toBeLessThan(0.05)
  for (const [i, state] of left.quarters.entries()) {
    expect(Math.abs(state.speed - right.quarters[i].speed)).toBeLessThan(0.5)
    expect(Math.abs(state.y - right.quarters[i].y)).toBeLessThan(1)
  }
})

it('climbs, crosses inverted and descends in a separate barrel roll at 205 m/s', async () => {
  await fly({ assist: false, pitch: 0.65 }, (flight) => {
    const start = flight.read()
    for (let i = 0; i < Math.round(0.7 / stepTime); i++) flight.tick()
    flight.controls.roll = 0.6
    const { seconds, quarters } = measureTurn(flight, 8)
    const [first, inverted, third, end] = quarters
    console.info({
      seconds,
      path: quarters.map(({ x, y }) => ({ deltaX: x - start.x, deltaY: y - start.y })),
    })
    // The trajectory must arc up and across, then return near entry altitude.
    expect(first.y - start.y).toBeGreaterThan(25)
    expect(inverted.y - Math.max(first.y, third.y)).toBeGreaterThan(10)
    expect(Math.abs(inverted.roll)).toBeGreaterThan(2.9)
    expect(third.x - first.x).toBeGreaterThan(60)
    expect(third.verticalSpeed).toBeLessThan(0)
    expect(Math.abs(end.y - start.y)).toBeLessThan(10)
  })
})

it('keeps fine assisted corrections gentle and levels after release', async () => {
  await fly({ roll: 0.3 }, ({ tick, controls }) => {
    let angle = 0
    for (let i = 0; i < 240; i++) angle += tick() * stepTime
    expect(angle).toBeGreaterThan(0.3)
    expect(angle).toBeLessThan(0.45)
    controls.roll = 0
    for (let i = 0; i < 480; i++) angle += tick() * stepTime
    expect(Math.abs(angle)).toBeLessThan(0.08)
  })
})

// Integrate body pitch rate q, since Euler pitch never exceeds ±90° in a loop.
it.each([0.42, 1])(
  'completes an assisted loop at throttle %s, then levels after release',
  async (throttle) => {
    await fly({ assist: true, pitch: 1, throttle }, ({ tick, controls, read, pitchRate }) => {
      let angle = 0
      let slowest = Infinity
      let steps = 0
      for (; angle < 2 * Math.PI && steps < 40 / stepTime; steps++) {
        tick()
        angle += pitchRate() * stepTime
        slowest = Math.min(slowest, read().speed)
      }
      expect(angle).toBeGreaterThanOrEqual(2 * Math.PI)
      expect(slowest).toBeGreaterThan(80)
      controls.pitch = 0
      for (let i = 0; i < 12 / stepTime; i++) tick()
      expect(Math.abs(read().pitch)).toBeLessThan(0.1)
      expect(Math.abs(read().roll)).toBeLessThan(0.1)
    })
  },
)

it('keeps a banked turn without assist after the stick is released', async () => {
  await fly({ assist: false, roll: 1 }, ({ tick, controls, read }) => {
    for (let i = 0; i < 0.6 / stepTime; i++) tick()
    controls.roll = 0
    for (let i = 0; i < 5 / stepTime; i++) tick()
    expect(read().roll).toBeGreaterThan(0.7)
    expect(read().roll).toBeLessThan(1.1)
  })
})

it('holds the bank in a firm assisted turn', async () => {
  await fly({ assist: true, roll: 1 }, ({ tick, controls, read }) => {
    for (let i = 0; i < 0.6 / stepTime; i++) tick()
    Object.assign(controls, { roll: 0, pitch: 1, throttle: 0.8 })
    for (let i = 0; i < 3 / stepTime; i++) tick()
    expect(read().roll).toBeGreaterThan(0.7)
    expect(read().heading).toBeGreaterThan(0.3)
  })
})
