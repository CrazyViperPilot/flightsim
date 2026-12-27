import { it, expect } from 'vitest'
import { avionics, runwaySymbol, gearLabel } from '../src/cockpit/avionics'

it('changes display modes without changing the map settings or consuming flight controls', () => {
  const a = avionics()
  expect(a.select('gear')).toBe(false)
  expect(a.range).toBe(5)
  a.select('rangeUp')
  a.select('orientation')
  for (const name of ['attitude', 'systems', 'engine']) {
    expect(a.select(name)).toBe(true)
    expect(a.page).toBe(name)
    expect(a.northUp).toBe(true)
    expect(a.range).toBe(10)
  }
  expect(avionics().northUp).toBe(false)
  for (let i = 0; i < 8; i++) a.select('rangeUp')
  expect(a.range).toBe(40)
  for (let i = 0; i < 8; i++) a.select('rangeDown')
  expect(a.range).toBe(2)
})
it('plots the runway in nautical miles, preserving the bearing beyond the selected range', () => {
  const point = { x: 3 * 1852, z: -4 * 1852 }
  const a = runwaySymbol(point, 10)
  expect(a.x).toBeCloseTo(-0.3)
  expect(a.y).toBeCloseTo(0.4)
  expect(a.distance).toBeCloseTo(5)
  expect(a.offScale).toBe(false)
  const b = runwaySymbol(point, 2)
  expect(b.offScale).toBe(true)
  expect(b.x).toBeCloseTo(-0.6)
  expect(b.y).toBeCloseTo(0.8)
  expect(runwaySymbol({ x: 0, z: 0 }, 2).distance).toBe(0)
})
it('reports gear in transit during extension and retraction', () => {
  expect([0, 0.014, 0.5, 0.94, 0.98, 1].map(gearLabel)).toEqual([
    'GEAR UP',
    'TRANSIT',
    'TRANSIT',
    'TRANSIT',
    'GEAR DN',
    'GEAR DN',
  ])
})

it('bounds all four console dials and synchronizes map keys with the range knob', () => {
  const a = avionics()
  for (const dial of ['range', 'hudLevel', 'mfdLevel', 'flood'] as const) {
    for (let i = 0; i < 6; i++) expect(a.select(dial + '+')).toBe(true)
    expect(a.dials[dial]).toBe(4)
    for (let i = 0; i < 6; i++) expect(a.select(dial + '-')).toBe(true)
    expect(a.dials[dial]).toBe(0)
  }
  expect(a.range).toBe(2)
  a.select('rangeUp')
  expect(a.dials.range).toBe(1)
  expect(a.select('gear+')).toBe(false)
})

it('isolates powered-down display keys and preserves the page across light changes', () => {
  const a = avionics()
  a.select('systems')
  a.select('rightMfd')
  expect(a.select('engine')).toBe(false)
  expect(a.select('rangeUp')).toBe(true)
  a.select('leftMfd')
  expect(a.select('rangeDown')).toBe(false)
  a.setNight(true)
  expect(a.page).toBe('systems')
  expect(a.range).toBe(10)
  expect(a.switches.landing).toBe(true)
  a.select('landing')
  a.select('flood+')
  a.setNight(true)
  expect(a.dials.flood).toBe(3)
  expect(a.switches.landing).toBe(false)
  a.select('lampTest')
  a.select('restore')
  expect(a.page).toBe('engine')
  expect(a.switches).toMatchObject({ landing: true, rightMfd: true, leftMfd: true, lampTest: false })
  expect(a.dials).toEqual({ hudLevel: 2, mfdLevel: 2, range: 1, flood: 2 })
  a.setNight(false)
  expect(a.dials).toEqual(avionics().dials)
  expect(a.switches).toEqual(avionics().switches)
})
