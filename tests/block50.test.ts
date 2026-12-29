import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { avionics } from '../src/cockpit/avionics'
import { approachLight, dataLines } from '../src/cockpit/dataEntry'
import { sampleState } from '../src/cockpit/inspection'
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
  const page = (germany = true) => dataLines(s, a.ded, germany).join(' ')
  expect(page()).toContain('HDG 270')
  a.select('systems')
  a.select('dedFix')
  expect(page()).toContain('51.200° N 10.500° E')
  expect(page(false)).toContain('EAST   0 M')
  a.select('dedTime')
  expect(page()).toContain('01:01:01')
  s.time = 1
  expect(page()).toContain('00:00:01')
  a.select('dedCruise')
  expect(page()).toContain('311 KT')
  expect(a.page).toBe('systems')
  a.reset()
  expect(a.ded).toBe('dedNav')
})
it('only indicates approach angle with gear extended', () => {
  expect([9, 12.5, 15].map((angle) => approachLight((angle * Math.PI) / 180, 1))).toEqual([2, 1, 0])
  expect(approachLight(0.22, 0.6)).toBe(-1)
})
