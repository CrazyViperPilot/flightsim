import { describe, expect, it } from 'vitest'
import { ufc } from '../src/cockpit/ufc'
import { flightPlan } from '../src/cockpit/waypoints'
import { sampleState } from '../src/cockpit/inspection'
import { missions, route, valley } from '../src/missions'
import { rangeId, rangeTargets } from '../src/missions/range'
import { airportCodes, airports, depart } from '../src/world/airports'
import { cities } from '../src/world/germany'

const germany = flightPlan(7)
const flight = flightPlan(0)

describe('steerpoints', () => {
  it('have unique numbers that fit the field and leave 91 to 99 for marks', () => {
    for (let id = 0; id < missions.length; id++) {
      const { points } = flightPlan(id)
      const numbers = points.map((p) => p.number)
      expect(new Set(numbers).size).toBe(numbers.length)
      for (const { number, name } of points) {
        expect(number).toBeGreaterThan(0)
        expect(number).toBeLessThan(1000)
        expect(number < 91 || number > 99).toBe(true)
        expect(name).toMatch(/^[A-ZÄÖÜ0-9 /.-]{2,24}$/)
      }
    }
  })
  it('cover every city and airport in Germany at their place', () => {
    for (const [name, [x, z]] of Object.entries(cities))
      expect(germany.points, name).toContainEqual(
        expect.objectContaining({ name: name.toUpperCase().replace('ß', 'SS'), group: 'CITY', x, z }),
      )
    for (const code of airportCodes) {
      const point = germany.points.find((p) => p.name.startsWith(code))!
      const { start, finish } = airports[code].strips[0]
      expect(point.x).toBeCloseTo((start[0] + finish[0]) / 2)
      expect(point.z).toBeCloseTo((start[1] + finish[1]) / 2)
    }
    expect(germany.points.some((p) => p.name === 'ZUGSPITZE')).toBe(true)
  })
  it('cover the runway, the rings and the targets of the training valley', () => {
    const at = (x: number, z: number) => flight.points.some((p) => p.x === x && p.z === z)
    expect(flight.points[0]).toMatchObject({ number: 1, x: 0, z: 0 })
    for (const [x, , z] of [...valley, ...route]) expect(at(x, z)).toBe(true)
    const range = flightPlan(rangeId)
    for (const t of rangeTargets().filter((t) => !t.orbit))
      expect(range.points).toContainEqual(expect.objectContaining({ x: t.x, z: t.z, group: 'TARGET' }))
  })
  it('stay within the valley or within Germany', () => {
    expect(flight.points.some((p) => p.group === 'CITY')).toBe(false)
    expect(germany.points.some((p) => p.group === 'RING')).toBe(false)
  })
})

describe('runways', () => {
  it('has both directions of every strip', () => {
    const strips = airportCodes.flatMap((code) => airports[code].strips)
    expect(germany.runways).toHaveLength(2 * strips.length)
    expect(flight.runways.map((r) => r.name)).toEqual(['RWY 36', 'RWY 18'])
  })
  it('head the way their number says', () => {
    for (const { name, heading } of germany.runways) {
      const number = Number(/ (\d\d)[LCR]?$/.exec(name)![1])
      const off = heading - (number * Math.PI) / 18
      // Magnetic numbers and true headings are a few degrees apart.
      expect(Math.cos(off), name).toBeGreaterThan(Math.cos(0.3))
    }
  })
  it('puts a departing aircraft on the centreline of its runway', () => {
    const { x, z, heading } = depart('EDDM')
    const u = ufc(3800)
    u.load(germany)
    const s = { ...sampleState(), x, z, y: 700, heading: (heading! * Math.PI) / 180 }
    u.update(s)
    u.press('icp1')
    u.press('icpEntr')
    expect(u.nav().ils!.name).toBe('EDDM 08L')
    expect(u.nav().ils!.across).toBeCloseTo(0, 3)
  })
  it('agrees with the glide path that the landing mission flies', () => {
    const u = ufc(3800)
    u.load(flightPlan(2))
    // 5.2 % down to a point at z = 1200, see simulation/model.ts.
    u.update({ ...sampleState(), x: 0, z: 6200, y: 20 + 5000 * 0.052, heading: 0 })
    u.press('icp1')
    u.press('icpEntr')
    expect(u.nav().ils).toMatchObject({ name: 'RWY 36' })
    expect(Math.abs(u.nav().ils!.above!)).toBeLessThan(0.001)
    expect(u.nav().ils!.across).toBeCloseTo(0)
  })
})

it('names the station of each mission and the position in its own coordinates', () => {
  expect(flight.channel).toBe('TOWER')
  expect(flightPlan(8).channel).toBe('WINGMAN')
  expect(flightPlan(rangeId).channel).toBe('RANGE')
  expect(germany.position!({ x: 0, z: 0 })).toEqual(['51.200° N', '10.500° E'])
  expect(flight.position).toBeUndefined()
})
