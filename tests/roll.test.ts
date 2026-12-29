import { it, expect } from 'vitest'
import { readFile } from 'node:fs/promises'
import { JSBSimSdk } from '@0x62/jsbsim-wasm'
import { wasmBinaryUrl, wasmModuleUrl } from '@0x62/jsbsim-wasm/wasm'
import { initialize, files, stepTime } from '../src/simulation/model'
import { neutral, type ControlInput } from '../src/contracts'
import { sampleCount } from '../src/world/germany'

const data = Promise.all(files.map((file) => readFile('public/jsbsim/' + file, 'utf8')))
async function fly(input: Partial<ControlInput>, check: (tick: () => number, c: ControlInput) => void) {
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
    check(() => {
      model.step(controls)
      return sdk.getPropertyValue('velocities/p-rad_sec') * stepTime
    }, controls)
    expect(model.read().crashed).toBe(false)
  } finally {
    sdk.destroy()
  }
}

// Integrate body-axis roll rate, not the Euler angle that wraps at ±pi.
for (const assist of [true, false])
  for (const roll of [-1, 1]) {
    it('completes a full axial rotation at 205 m/s, stick ' + roll + ', assist ' + assist, async () => {
      await fly({ assist, roll }, (tick) => {
        let angle = 0,
          steps = 0
        while (angle < 2 * Math.PI && steps < 480) {
          angle += tick() * roll
          steps++
        }
        expect(angle).toBeGreaterThanOrEqual(2 * Math.PI)
        expect(steps * stepTime).toBeGreaterThan(2)
        expect(steps * stepTime).toBeLessThan(3.5)
      })
    })
  }
it('keeps fine assisted corrections gentle and levels after release', async () => {
  await fly({ roll: 0.3 }, (tick, c) => {
    let angle = 0
    for (let i = 0; i < 240; i++) angle += tick()
    expect(angle).toBeGreaterThan(0.3)
    expect(angle).toBeLessThan(0.45)
    c.roll = 0
    for (let i = 0; i < 480; i++) angle += tick()
    expect(Math.abs(angle)).toBeLessThan(0.08)
  })
})
