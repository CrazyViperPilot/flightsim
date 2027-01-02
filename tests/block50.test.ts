import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { avionics } from '../src/cockpit/avionics'
import { approachLight } from '../src/cockpit/dataEntry'
import { sampleState } from '../src/cockpit/inspection'
import { flightPlan } from '../src/cockpit/waypoints'
import { missions } from '../src/missions'
import { files } from '../src/simulation/model'

it('loads the engine referenced by the Block 50 aircraft definition', () => {
  const [airframe, engine] = files.map((f) => readFileSync('public/jsbsim/' + f, 'utf8'))
  expect(airframe).toContain('<engine file="F110-GE-129">')
  expect(engine).toContain('<turbine_engine name="F110-GE-129">')
  expect(engine).toMatch(/<milthrust>\s+17155\.0/)
  expect(engine).toMatch(/<maxthrust>\s+29588\.0/)
})
it('uses simulation time and the appropriate coordinates on the DED', () => {
  const a = avionics()
  const s = { ...sampleState(), time: 3661.4, x: 0, z: 0, heading: -Math.PI / 2 }
  const page = () => {
    a.ufc.update(s)
    return a.ufc.screen().lines.join(' ')
  }
  a.ufc.load(flightPlan(missions.findIndex((m) => m.spawn === 'germany')))
  expect(page()).toMatch(/270/)
  a.select('mfdR12')
  a.select('icp8')
  expect(page()).toContain('51.200')
  expect(page()).toContain('10.500')
  expect(a.ded).toBe('FIX')
  a.ufc.load(flightPlan(1))
  a.select('icp8')
  expect(page()).toMatch(/EAST +0 M/)
  a.select('icpRcl')
  a.select('icp6')
  expect(page()).toContain('01:01:01')
  s.time = 1
  expect(page()).toContain('00:00:01')
  a.select('icpRcl')
  a.select('icpList')
  a.select('icp3')
  expect(page()).toContain('311 KT')
  expect(a.mfd.page('right')).toBe('SYS')
  a.reset()
  expect(a.ded).toBe('CNI')
})
it('only indicates approach angle with gear extended', () => {
  expect([9, 12.5, 15].map((angle) => approachLight((angle * Math.PI) / 180, 1))).toEqual([2, 1, 0])
  expect(approachLight(0.22, 0.6)).toBe(-1)
})
