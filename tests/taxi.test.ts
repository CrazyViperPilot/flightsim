import { it, expect } from 'vitest'
import { readFile } from 'node:fs/promises'
import { JSBSimSdk } from '@0x62/jsbsim-wasm'
import { wasmBinaryUrl, wasmModuleUrl } from '@0x62/jsbsim-wasm/wasm'
import { initialize, files } from '../src/simulation/model'
import { neutral, type FlightState } from '../src/contracts'
import { Mission, missions } from '../src/missions'
import { taxi, taxiStep } from '../src/missions/taxi'
import { detectObstacleCollision } from '../src/world/obstacles'

const training = () => new Mission(missions.findIndex((m) => m.spawn === 'apron'))
const stopped = { x: taxi.stop, z: taxi.turn, speed: 0, heading: Math.PI * 1.5, grounded: true }
it('requires the southbound leg, alignment and a complete stop before the holding line', () => {
  expect(taxiStep(stopped, false)?.title).toBe('Rollweg verlassen')
  expect(taxiStep({ ...stopped, x: 100, z: taxi.start }, false)?.title).toBe('Rollweg verlassen')
  for (const change of [{ speed: 2 }, { heading: 0 }, { z: 1310 }, { x: 105 }]) {
    expect(taxiStep({ ...stopped, ...change }, true)).toBeUndefined()
  }
  expect(taxiStep(stopped, true)?.score).toBe(100)
  for (const change of [{ speed: 11 }, { grounded: false }, { x: 85 }])
    expect(taxiStep({ ...stopped, ...change }, true)?.score).toBe(0)
})
it('prioritizes collisions over mission success and reports the obstacle once', () => {
  const mission = training()
  mission.index = 1
  const s = { ...stopped, crashed: true } as FlightState
  expect(mission.step(s, 20, 'hangar-8')).toMatchObject({ title: 'Kollision · Halle 08', score: 0 })
  expect(mission.step(s, 20, 'hangar-8')).toBeUndefined()
})
it('taxies from stand 08 via both turns to the runway 36 hold in JSBSim', async () => {
  const sdk = await JSBSimSdk.create({
    moduleUrl: wasmModuleUrl,
    wasmUrl: wasmBinaryUrl,
    log: { console: false },
  })
  try {
    const model = initialize(
      sdk,
      await Promise.all(files.map((f) => readFile('public/jsbsim/' + f, 'utf8'))),
      'apron',
    )
    const c = { ...neutral(), gear: true, throttle: 0 }
    const mission = training()
    let prev = model.read()
    for (let i = 0; i < 120 * 5; i++) model.step(c)
    expect(model.read().x).toBeCloseTo(taxi.stand, 1)
    expect(model.read().speed).toBeLessThan(0.1)
    for (let i = 0; i < 120 * 55; i++) {
      const s = model.read()
      const result = mission.step(s, 20, detectObstacleCollision(prev, s)?.id)
      if (result) {
        expect(result.title).toBe('Rollhalt erreicht')
        expect(result.score).toBeGreaterThan(85)
        return
      }
      const target = s.x > 139 ? 270 : s.z < 1305 ? 180 : 270
      c.throttle = s.speed < 4 && s.x > 96 ? 0.1 : 0
      c.yaw = Math.max(-1, Math.min(1, (target - (s.heading * 180) / Math.PI) / 15))
      c.brakes = s.speed > 5.5 || s.x < 96
      prev = s
      model.step(c)
    }
    throw Error('Rollhalt nicht erreicht')
  } finally {
    sdk.destroy()
  }
}, 20000)
