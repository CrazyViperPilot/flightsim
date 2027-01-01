import { it, expect } from 'vitest'
import { readFile } from 'node:fs/promises'
import { JSBSimSdk } from '@0x62/jsbsim-wasm'
import { wasmBinaryUrl, wasmModuleUrl } from '@0x62/jsbsim-wasm/wasm'
import { initialize, files, spawns } from '../src/simulation/model'
import { neutral, type Spawn } from '../src/contracts'
import { sampleCount } from '../src/world/germany'

const data = Promise.all(files.map((path) => readFile('public/jsbsim/' + path, 'utf8')))
const heights = new Uint16Array(sampleCount)
async function flight(
  height: number,
  speed: number,
  seconds: number,
  pitch = 0,
  throttle = 1,
  spawn: Spawn = 'germany',
) {
  const sdk = await JSBSimSdk.create({
    moduleUrl: wasmModuleUrl,
    wasmUrl: wasmBinaryUrl,
    log: { console: false },
  })
  try {
    // Change only the initial airspeed before JSBSim trims the aircraft.
    const set = sdk.setPropertyValue.bind(sdk)
    if (spawn === 'germany')
      sdk.setPropertyValue = (k, v) => set(k, k === 'ic/vt-fps' ? speed / 0.3048 : v)
    // Above sustained speed longitudinal trim has no thrust solution. Start untrimmed.
    if (speed > 400) sdk.doTrim = () => undefined
    const model = initialize(
      sdk,
      await data,
      spawn,
      false,
      spawn === 'germany' ? { start: { x: 0, z: 0, heightAGL: height }, heights } : undefined,
    )
    const c = { ...neutral(), gear: spawn !== 'germany', assist: spawn !== 'germany', pitch, throttle }
    let peak = 0,
      min = 0,
      top = false,
      loop = false,
      stall = false,
      recovered = false,
      empty = Infinity,
      rpm = 0
    let s = model.read()
    const initial = s.fuel
    let integral = 0
    for (let i = 0; i < seconds * 120 && !s.crashed; i++) {
      if (spawn === 'runway' && s.speed > 77) c.pitch = 1
      if (spawn === 'approach' && s.grounded) {
        c.throttle = 0
        c.brakes = true
      }
      if (!pitch && spawn === 'germany') {
        c.roll = -s.roll * 0.6
        integral += (height - s.y) / 120
        c.pitch = Math.max(
          -0.4,
          Math.min(
            0.4,
            (((height - s.y) * 0.28 + integral * 0.015 - s.verticalSpeed * 1.6) * 3) / s.speed -
              sdk.getPropertyValue('velocities/q-rad_sec') * 1.5,
          ),
        )
      }
      model.step(c)
      s = model.read()
      peak = Math.max(peak, s.g)
      min = Math.min(min, s.g)
      top ||= Math.cos(s.roll) < -0.9
      loop ||= top && Math.cos(s.roll) > 0.9 && s.pitch > 0 && s.verticalSpeed > 0
      stall ||= s.aoa > 0.32
      recovered ||= stall && Math.abs(s.aoa) < 0.28 && s.speed > 120 && s.verticalSpeed > 0
      if (s.fuel <= 0.00001) {
        empty = Math.min(empty, s.time)
        rpm = Math.max(rpm, s.rpm)
      }
      if (s.time > empty + 3 || (loop && throttle > 0)) break
    }
    const mach = sdk.getPropertyValue('velocities/mach')
    expect(s.crashed).toBe(false)
    return { s, peak, min, loop, stall, recovered, empty, rpm, mach, initial }
  } finally {
    sdk.destroy()
  }
}
it.each([
  [1000, 1.15, 1.25],
  [11000, 1.9, 2.1],
])(
  'level full power at %i m',
  async (h, lo, hi) => {
    const { s, mach } = await flight(h, 205, 180)
    expect(Math.abs(s.y - h)).toBeLessThan(50)
    expect(mach).toBeGreaterThanOrEqual(lo)
    expect(mach).toBeLessThanOrEqual(hi)
  },
  60000,
)
it('afterburner endurance and windmilling', async () => {
  const { initial, empty, rpm } = await flight(1000, 205, 600)
  expect(initial).toBeCloseTo(1)
  expect(empty).toBeGreaterThanOrEqual(360)
  expect(empty).toBeLessThan(600)
  expect(rpm).toBeLessThanOrEqual(1)
}, 90000)
it.each([
  [3000, 438, 8],
  [3100, 220, 6],
])('full pull at %i m', async (h, v, g) => {
  const { peak } = await flight(h, v, 5, 1)
  expect(peak).toBeGreaterThanOrEqual(g)
  expect(peak).toBeLessThanOrEqual(9.3)
})
it('limits negative load', async () => {
  const { min } = await flight(3000, 438, 3, -1)
  expect(min).toBeGreaterThan(-3.4)
  expect(min).toBeLessThan(-2.5)
})
it('idle stall and recovery', async () => {
  const { stall, recovered } = await flight(6000, 205, 60, 1, 0)
  expect(stall && recovered).toBe(true)
})
it('loop from 400 kt', async () =>
  expect((await flight(1000, (400 * 1852) / 3600, 35, 1)).loop).toBe(true))
it('takeoff', async () => expect((await flight(0, 0, 18, 0, 1, 'runway')).s.y).toBeGreaterThan(50))
it(
  'landing',
  async () => expect((await flight(0, 0, 90, 0, spawns.approach[3], 'approach')).s.grounded).toBe(true),
  30000,
)

it.each(['air', 'approach', 'runway'] as const)(
  'feeds vertical wind only in eligible flight at %s',
  async (spawn) => {
    const sdk = await JSBSimSdk.create({
      moduleUrl: wasmModuleUrl,
      wasmUrl: wasmBinaryUrl,
      log: { console: false },
    })
    try {
      const model = initialize(sdk, await data, spawn)
      const c = { ...neutral(), gear: spawn !== 'air', turbulence: 1 }
      const wind = () => sdk.getPropertyValue('atmosphere/total-wind-down-fps')
      model.step(c)
      if (spawn === 'air') expect(Math.abs(wind())).toBeGreaterThan(0.001)
      else expect(wind()).toBeCloseTo(0)
      c.turbulence = 0
      model.step(c)
      expect(wind()).toBeCloseTo(0)
    } finally {
      sdk.destroy()
    }
  },
)
