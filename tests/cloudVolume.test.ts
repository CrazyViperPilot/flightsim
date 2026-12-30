import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { cloudLayout, cloudBudget } from '../src/world/clouds'
import { cloudTexture } from '../src/world/cloudVolume'
import { aboveClouds, approachLandscape, cloudApproach, elevation } from '../src/world/germany'
import { JSBSimSdk } from '@0x62/jsbsim-wasm'
import { wasmBinaryUrl, wasmModuleUrl } from '@0x62/jsbsim-wasm/wasm'
import { initialize, files, spawns } from '../src/simulation/model'
import { neutral } from '../src/contracts'

const volume = gunzipSync(readFileSync('src/world/cloud-volume.bin'))
function density(tile: number, x: number, y: number, z: number) {
  return volume[4 * (x + 160 * (y + 60 * (tile % 2) + 120 * (z + 100 * Math.floor(tile / 2))))]
}
it('keeps the four density fields isolated under trilinear filtering', () => {
  const { image } = cloudTexture(volume)
  expect([image.width, image.height, image.depth]).toEqual([160, 120, 200])
  expect(() => cloudTexture(volume.subarray(1))).toThrow()
  for (let tile = 0; tile < 4; tile++) {
    expect(density(tile, 80, 23, 50)).toBeGreaterThan(80)
    for (const y of [0, 59]) {
      for (let z = 0; z < 100; z += 3)
        for (let x = 0; x < 160; x += 3) if (density(tile, x, y, z)) throw Error('Non-empty Y boundary')
    }
    for (const z of [0, 99]) {
      for (let y = 0; y < 60; y += 3)
        for (let x = 0; x < 160; x += 3) if (density(tile, x, y, z)) throw Error('Non-empty Z boundary')
    }
  }
})

it('preserves the near volume through entry, overflight and a backwards seek', () => {
  const layout = cloudLayout()
  const bank = layout(0, 0, 0, 0, 'day', cloudBudget.Balanced, true).find((b) => b.index === 0)!
  const { x, y, z } = bank
  const get = (alt: number, t: number, grey = false) =>
    layout(x, alt, z, t, grey ? 'overcast' : 'day', cloudBudget.Balanced, true)
  const snapshot = structuredClone(get(y, 0))
  const centre = snapshot.find((c) => c.index === 0)!
  expect(centre.fade).toBe(1)
  expect(centre.distance).toBeCloseTo(0)
  const moved = get(y, 10, true).find((c) => c.index === 0)!
  expect([moved.dx, moved.dy, moved.dz]).toEqual([64, -820, 11])
  expect(get(12000, 0).find((c) => c.index === 0)?.fade).toBe(1)
  expect(get(y, 0)).toEqual(snapshot)
})

it('keeps both neighbours as the origin crosses the old 16 km wrap boundary', () => {
  const layout = cloudLayout()
  const { x, y, z } = layout(0, 0, 0, 0, 'day', cloudBudget.Ultra, true).find((c) => c.index === 0)!
  const copies = (shift: number) => {
    const banks = layout(x + 16000 + shift, y, z, 0, 'day', cloudBudget.Ultra, true)
    expect(banks.length).toBeLessThanOrEqual((cloudBudget.Ultra * 4) / 3)
    expect(banks.every((b, i) => !i || banks[i - 1].distance >= b.distance)).toBe(true)
    return banks
      .filter((c) => c.index === 0 && c.fade === 1)
      .map((c) => c.dx)
      .sort((a, b) => a - b)
  }
  expect(copies(-1)).toEqual([-15999, 16001])
  expect(copies(1)).toEqual([-16001, 15999])
})

it('flies through dense cloud over Salzland and starts above the deck over the Börde', async () => {
  const heights = new Uint16Array(readFileSync('public/germany/height.bin').buffer)
  const layout = cloudLayout()
  const sdk = await JSBSimSdk.create({
    moduleUrl: wasmModuleUrl,
    wasmUrl: wasmBinaryUrl,
    log: { console: false },
  })
  try {
    const start = approachLandscape(cloudApproach)
    const model = initialize(
      sdk,
      files.map((file) => readFileSync('public/jsbsim/' + file, 'utf8')),
      'germany',
      false,
      { start, heights },
    )
    const controls = { ...neutral(), throttle: spawns.germany[3] }
    const coverage = () => {
      const s = model.read()
      const banks = layout(s.x, s.y, s.z, s.time, 'day', cloudBudget.Balanced, true)
      return Math.max(
        0,
        ...banks.map((c) => {
          const cell = (c.width * 1.25) / 160
          const x = Math.floor(80 - c.dx / cell),
            y = Math.floor(30 - c.dy / cell),
            z = Math.floor(50 - c.dz / cell)
          return x < 0 || x >= 160 || y < 0 || y >= 60 || z < 0 || z >= 100
            ? 0
            : density(c.tile, x, y, z)
        }),
      )
    }
    expect(coverage()).toBe(0)
    for (let i = 0; i < 20 * 120; i++) model.step(controls)
    expect(coverage()).toBeGreaterThan(160)
    expect(model.read().crashed).toBe(false)
    const high = approachLandscape(aboveClouds)
    const altitude = elevation(heights, high.x, high.z) + high.heightAGL!
    expect(high.heading).toBe(310)
    expect(
      layout(high.x, altitude, high.z, 0, 'sunset', 90, true).every(
        (b) => b.dy + (b.width * 1.25 * 0.375) / 2 < 0,
      ),
    ).toBe(true)
  } finally {
    sdk.destroy()
  }
})
