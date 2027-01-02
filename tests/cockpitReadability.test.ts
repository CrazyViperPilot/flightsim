import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as T from 'three'
import { neutral } from '../src/contracts'
import { annunciators } from '../src/cockpit/annunciators'
import { avionics } from '../src/cockpit/avionics'
import { cluster } from '../src/cockpit/displays'
import { sampleState } from '../src/cockpit/inspection'
import { panelLighting } from '../src/cockpit/lighting'
import { paintChart } from '../src/cockpit/movingMap'

vi.mock('../src/cockpit/movingMap', () => ({ terrainChart: vi.fn(), paintChart: vi.fn() }))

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

it('skips content on each unpowered screen while keeping the standby readouts live', () => {
  const { controls, displays } = cluster()
  const scene = { s: sampleState(), c: neutral() }
  controls.setNight(true)
  controls.select('systems')
  controls.select('filter')
  for (const [command, left, right] of [
    ['leftMfd', false, true],
    ['rightMfd', false, false],
    ['leftMfd', true, false],
    ['restore', true, true],
  ] as const) {
    controls.select(command)
    legends.length = 0
    vi.mocked(paintChart).mockClear()
    for (const display of displays) display.paint(scene)
    expect(paintChart).toHaveBeenCalledTimes(Number(left))
    expect(legends.includes('HSD')).toBe(left)
    expect(legends.includes('SYSTEMS') || legends.includes('ENGINE  /  FUEL')).toBe(right)
    expect(legends).toContain('311 KT')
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
  update(state)
  expect(legends).toContain('LAMP TEST')
  expect(lights.caution.value).toBe(1)
  legends.length = 0
  controls.select('restore')
  update(state)
  expect(legends).toContain('GEAR DN')
  expect(lights.caution.value).toBe(0)
  state.fuel = 0.1
  update(state)
  controls.select('lampTest')
  update(state)
  controls.select('restore')
  update(state)
  expect(lights.caution.value).toBe(1)
})
