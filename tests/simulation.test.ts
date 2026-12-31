import { it, expect } from 'vitest'
import { readFile } from 'node:fs/promises'
import { JSBSimSdk } from '@0x62/jsbsim-wasm'
import { wasmBinaryUrl, wasmModuleUrl } from '@0x62/jsbsim-wasm/wasm'
import { initialize, files, spawns } from '../src/simulation/model'
import { neutral, type Spawn } from '../src/contracts'
import { Mission, landingScore, route, valley } from '../src/missions'
import { terrainHeight } from '../src/world/height'
const data = Promise.all(files.map((path) => readFile('public/jsbsim/' + path, 'utf8')))
async function simulate(spawn: Spawn, seconds: number, roll = false) {
  const sdk = await JSBSimSdk.create({
    moduleUrl: wasmModuleUrl,
    wasmUrl: wasmBinaryUrl,
    log: { console: false },
  })
  try {
    const model = initialize(sdk, await data, spawn)
    const c = {
      ...neutral(),
      gear: spawn === 'approach' || spawn === 'runway',
      throttle: spawn === 'runway' ? 1 : spawns[spawn][3],
    }
    const m = new Mission(spawn === 'approach' ? 5 : spawn === 'runway' ? 1 : 0)
    let movingGear = false,
      bankDeflection = 0
    let score: number | undefined
    for (let i = 0; i < 120 * seconds; i++) {
      const s = model.read()
      movingGear ||= s.gearPosition > 0.1 && s.gearPosition < 0.9
      bankDeflection = Math.max(bankDeflection, Math.abs(s.aileron))
      if (spawn === 'runway' && s.speed > 77) {
        c.pitch = 1
        if (s.y > 25) c.gear = false
      }
      if (spawn === 'approach' && s.grounded) {
        c.throttle = 0
        c.brakes = true
      }
      if (roll) c.roll = s.time > 2 && s.time < 4 ? 0.9 : 0
      const result = m.step(s, terrainHeight(s.x, s.z))
      if (result) {
        score = result.score
        break
      }
      model.step(c)
    }
    const s = model.read()
    expect(s.crashed).toBe(false)
    expect(s.fuel).toBeLessThan(1)
    return { s, score, movingGear, bankDeflection }
  } finally {
    sdk.destroy()
  }
}
it('F-16C Block 50 maintains altitude with assistance', async () => {
  const { s } = await simulate('air', 25)
  expect(s.time).toBeCloseTo(25)
  expect(Math.abs(s.y - 1100)).toBeLessThan(10)
  expect(s.z).toBeLessThan(1800)
}, 15000)
it('roll and release turns right reproducibly', async () => {
  const a = await simulate('air', 10, true),
    b = await simulate('air', 10, true)
  expect(a.bankDeflection).toBeGreaterThan(0.01)
  expect(a.s.x).toBeGreaterThan(80)
  expect(a.s).toEqual(b.s)
}, 15000)
it('accelerates, rotates, retracts gear and climbs above 1500 feet', async () => {
  const { s, score, movingGear } = await simulate('runway', 35)
  expect(movingGear).toBe(true)
  expect(s.gearPosition).toBeCloseTo(0)
  expect(s.gear).toBe(false)
  expect(score).toBe(100)
}, 15000)
it('flies assisted final, touches down on 36 and rolls to a stop', async () => {
  const { s, score } = await simulate('approach', 100)
  expect(s.grounded).toBe(true)
  expect(Math.abs(s.z)).toBeLessThan(1500)
  expect(score).toBeGreaterThan(80)
  expect(s.speed).toBeLessThan(4)
  expect(landingScore({ ...s, x: 0, z: 1150, heading: 0 }, -1)).toBe(96)
}, 25000)
it('low flight and navigation points clear the terrain', async () => {
  const { s } = await simulate('valley', 25)
  expect(Math.abs(s.y - 400)).toBeLessThan(15)
  for (const [x, y, z] of [...valley, ...route]) expect(y - terrainHeight(x, z)).toBeGreaterThan(100)
}, 15000)
it('reports actual rudder and brake travel rather than just command flags', async () => {
  const sdk = await JSBSimSdk.create({
    moduleUrl: wasmModuleUrl,
    wasmUrl: wasmBinaryUrl,
    log: { console: false },
  })
  try {
    const model = initialize(sdk, await data, 'air')
    const input = { ...neutral(), throttle: 0.28, yaw: 0.7, airbrake: true }
    let rudder = 0
    for (let i = 0; i < 360; i++) {
      model.step(input)
      rudder = Math.max(rudder, Math.abs(model.read().rudder))
    }
    expect(rudder).toBeGreaterThan(0.01)
    expect(model.read().brakePosition).toBeGreaterThan(0.85)
    input.airbrake = false
    for (let i = 0; i < 360; i++) model.step(input)
    expect(model.read().brakePosition).toBeCloseTo(0)
  } finally {
    sdk.destroy()
  }
}, 15000)
it('reports loaded struts, nose steering and continuous wheel angles on the runway', async () => {
  const sdk = await JSBSimSdk.create({
    moduleUrl: wasmModuleUrl,
    wasmUrl: wasmBinaryUrl,
    log: { console: false },
  })
  try {
    const model = initialize(sdk, await data, 'runway')
    // Keep all three wheels loaded while accelerating through 40 m/s.
    const input = { ...neutral(), gear: true, throttle: 1, yaw: 0.06 }
    for (let i = 0; i < 360; i++) model.step(input)
    const s = model.read()
    for (const distance of [s.noseCompression, s.leftCompression, s.rightCompression]) {
      expect(distance).toBeGreaterThan(0)
      expect(distance).toBeLessThan(0.17)
    }
    expect(Math.abs(s.noseSteer)).toBeGreaterThan(0.001)
    for (const angle of [s.noseSpin, s.leftSpin, s.rightSpin]) expect(angle).toBeGreaterThan(2 * Math.PI)
    expect(s.noseSpin).toBeGreaterThan(s.leftSpin)
    model.step(input)
    expect(model.read().rightSpin).toBeGreaterThan(s.rightSpin)
  } finally {
    sdk.destroy()
  }
}, 15000)

it.each([-1, 1])('preserves common flap deflection on approach with roll input %s', async (roll) => {
  const sdk = await JSBSimSdk.create({
    moduleUrl: wasmModuleUrl,
    wasmUrl: wasmBinaryUrl,
    log: { console: false },
  })
  try {
    const model = initialize(sdk, await data, 'approach')
    const input = { ...neutral(), gear: true, throttle: spawns.approach[3], roll }
    const flapAngle = () => sdk.getPropertyValue('fcs/flaperon-mix-rad')
    expect(flapAngle()).toBeCloseTo(0.349, 4)
    // One surface hits its stop. Only the other retracts under roll input.
    for (let i = 0; i < 18; i++) model.step(input)
    expect(flapAngle()).toBeCloseTo(0.212, 2)
  } finally {
    sdk.destroy()
  }
})
