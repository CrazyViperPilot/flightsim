import { it, expect } from 'vitest'
import { readFile } from 'node:fs/promises'
import { JSBSimSdk } from '@0x62/jsbsim-wasm'
import { wasmBinaryUrl, wasmModuleUrl } from '@0x62/jsbsim-wasm/wasm'
import { initialize, files } from '../src/simulation/model'
import { neutral } from '../src/contracts'
import { Mission } from '../src/missions'
import { terrainHeight } from '../src/world/height'
import { detectObstacleCollision } from '../src/world/obstacles'
it('navigates the valley using flight controls in JSBSim', async () => {
  const sdk = await JSBSimSdk.create({
    moduleUrl: wasmModuleUrl,
    wasmUrl: wasmBinaryUrl,
    log: { console: false },
  })
  try {
    const model = initialize(
      sdk,
      await Promise.all(files.map((f) => readFile('public/jsbsim/' + f, 'utf8'))),
      'valley',
      true,
    )
    const mission = new Mission(3),
      c = { ...neutral(), throttle: 0.25 }

    let prev = model.read()
    for (let i = 0; i < 120 * 110; i++) {
      const s = model.read()
      const result = mission.step(s, terrainHeight(s.x, s.z), detectObstacleCollision(prev, s)?.id)
      if (result) {
        expect(mission.passes).toHaveLength(6)
        expect(result.title).toBe('Talstrecke geschafft')
        expect(result.score).toBeGreaterThan(90)
        return
      }
      prev = s
      model.step(c)
    }
    throw Error('timeout')
  } finally {
    sdk.destroy()
  }
}, 30000)
