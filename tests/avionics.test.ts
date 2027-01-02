import { it, expect } from 'vitest'
import { avionics, runwaySymbol, gearLabel } from '../src/cockpit/avionics'

it('changes display modes without changing the map settings or consuming flight controls', () => {
  const a = avionics()
  expect(a.select('gear')).toBe(false)
  expect(a.range).toBe(5)
  a.select('mfdL19')
  a.select('mfdL8')
  for (const [key, name] of [
    [13, 'ADI'],
    [12, 'SYS'],
    [14, 'ENG'],
  ]) {
    expect(a.select('mfdR' + key)).toBe(true)
    expect(a.mfd.page('right')).toBe(name)
    expect(a.northUp).toBe(true)
    expect(a.range).toBe(10)
  }
  expect(avionics().northUp).toBe(false)
  for (let i = 0; i < 8; i++) a.select('mfdL19')
  expect(a.range).toBe(40)
  for (let i = 0; i < 8; i++) a.select('mfdL18')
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
  a.select('mfdL19')
  expect(a.dials.range).toBe(1)
  expect(a.select('gear+')).toBe(false)
})

it('isolates powered-down display keys and preserves the page across light changes', () => {
  const a = avionics()
  a.select('mfdR12')
  a.select('rightMfd')
  expect(a.select('mfdR14')).toBe(false)
  expect(a.select('mfdL19')).toBe(true)
  a.select('leftMfd')
  expect(a.select('mfdL18')).toBe(false)
  a.setNight(true)
  expect(a.mfd.page('right')).toBe('SYS')
  expect(a.range).toBe(10)
  expect(a.switches.landing).toBe(true)
  a.select('landing')
  a.select('flood+')
  a.setNight(true)
  expect(a.dials.flood).toBe(3)
  expect(a.switches.landing).toBe(false)
  a.select('lampTest')
  a.select('restore')
  expect(a.mfd.page('right')).toBe('ENG')
  expect(a.switches).toMatchObject({ landing: true, rightMfd: true, leftMfd: true, lampTest: false })
  expect(a.dials).toEqual({ hudLevel: 2, mfdLevel: 2, range: 1, flood: 2 })
  a.setNight(false)
  expect(a.dials).toEqual(avionics().dials)
  expect(a.switches).toEqual(avionics().switches)
})
