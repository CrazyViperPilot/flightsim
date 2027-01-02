import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as T from 'three'
import { neutral } from '../src/contracts'
import { annunciators } from '../src/cockpit/annunciators'
import { avionics } from '../src/cockpit/avionics'
import { cluster } from '../src/cockpit/displays'
import { sampleState } from '../src/cockpit/inspection'
import { panelLighting } from '../src/cockpit/lighting'

vi.mock('../src/world/height', async (original) => ({
  ...(await original<object>()),
  terrainHeight: () => 0,
}))

// Record what the panel actually paints, independently of the switch state.
const legends: string[] = []
beforeEach(() => {
  vi.stubGlobal('document', {
    createElement() {
      const canvas = {}
      const ctx = new Proxy({} as Record<string, unknown>, {
        get(own, key: string) {
          if (key in own) return own[key]
          if (key === 'canvas') return canvas
          if (key === 'fillText') return (label: string) => legends.push(label)
          if (key === 'createImageData')
            return (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
          if (key === 'createLinearGradient' || key === 'createRadialGradient')
            return () => ({ addColorStop() {} })
          return () => {}
        },
      })
      return Object.assign(canvas, { getContext: () => ctx })
    },
  })
})
afterEach(() => {
  legends.length = 0
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

it('skips content on each unpowered screen', () => {
  const { controls, displays } = cluster()
  const scene = { s: sampleState(), c: neutral() }
  controls.setNight(true)
  controls.select('mfdR12')
  controls.select('filter')
  for (const [command, left, right] of [
    ['leftMfd', false, true],
    ['rightMfd', false, false],
    ['leftMfd', true, false],
    ['restore', true, true],
  ] as const) {
    controls.select(command)
    legends.length = 0
    for (const display of displays) display.paint(scene)
    expect(legends.includes('HSD')).toBe(left)
    expect(legends.includes('NWS') || legends.includes('THR')).toBe(right)
  }
})

it('clears lamp test on reset but keeps a real low-fuel caution lit', () => {
  const controls = avionics()
  const lights = panelLighting()
  const paint = new T.MeshBasicMaterial()
  const update = annunciators(
    { box() {}, part() {}, black: paint, charcoal: paint, metal: paint, pale: paint, red: paint },
    controls,
    lights,
  )
  const state = sampleState()
  controls.setNight(true)
  controls.select('lampTest')
  update(state, neutral())
  expect(legends).toContain('LAMP TEST')
  expect(lights.caution.value).toBe(1)
  legends.length = 0
  controls.select('restore')
  update(state, neutral())
  expect(legends).toContain('GEAR DN')
  expect(lights.caution.value).toBe(0)
  state.fuel = 0.1
  update(state, neutral())
  controls.select('lampTest')
  update(state, neutral())
  controls.select('restore')
  update(state, neutral())
  expect(lights.caution.value).toBe(1)
})
