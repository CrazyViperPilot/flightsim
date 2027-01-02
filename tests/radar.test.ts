import { describe, expect, it } from 'vitest'
import { sampleState } from '../src/cockpit/inspection'
import { airTraffic, scan, type Craft } from '../src/cockpit/radar'
import { leaderAt } from '../src/missions/formation'
import { droneAt, rangeTargets } from '../src/missions/range'
import { airports } from '../src/world/airports'
import { circuit } from '../src/world/airportRoutes'

const mile = 1852
const s = { ...sampleState(), x: 0, y: 1000, z: 0, heading: 0, pitch: 0, roll: 0, time: 30 }
const craft = (x: number, z: number, y = 1000): Craft => ({ id: 'a', name: 'A', x, y, z, speed: 150 })
const reach = { range: 10, azimuth: Math.PI / 3 }
const flat = () => 0

describe('search ahead', () => {
  it('measures distance, direction, height and speed', () => {
    const [found] = scan(s, [craft(1000, -1000 * Math.sqrt(3), 1500)], reach, flat)
    expect(found.azimuth).toBeCloseTo(Math.PI / 6)
    expect(found.distance).toBeCloseTo(Math.hypot(2000, 500))
    expect(found).toMatchObject({ y: 1500, speed: 150 })
    expect(found.u).toBeCloseTo(151 / 2)
    expect(found.v).toBeLessThan(151)
  })
  it('ends at the range, the search area and behind the wing', () => {
    const sees = (x: number, z: number, y?: number, view = reach) =>
      scan(s, [craft(x, z, y)], view, flat).length === 1
    expect(sees(0, -9.9 * mile)).toBe(true)
    expect(sees(0, -10.1 * mile)).toBe(false)
    expect(sees(0, 2000)).toBe(false)
    expect(sees(2000, 0)).toBe(false)
    expect(sees(1000, -1000)).toBe(true)
    expect(sees(1000, -1000, 1000, { range: 10, azimuth: Math.PI / 6 })).toBe(false)
    // Steeply above, and again with the nose raised.
    expect(sees(0, -1000, 3000)).toBe(false)
    expect(scan({ ...s, pitch: 1 }, [craft(0, -1000, 3000)], reach, flat)).toHaveLength(1)
  })
  it('follows the heading and ignores the bank', () => {
    const turned = { ...s, heading: Math.PI / 2, roll: 1.2 }
    expect(scan(turned, [craft(3000, 0)], reach, flat)[0].azimuth).toBeCloseTo(0)
    expect(scan({ ...s, heading: 2 * Math.PI - 0.01 }, [craft(0, -3000)], reach, flat)).toHaveLength(1)
  })
  it('cannot look through a mountain', () => {
    const ridge = (x: number, z: number) => (Math.abs(z + 5000) < 300 ? 1400 : 0)
    expect(scan(s, [craft(0, -10000)], reach, ridge)).toEqual([])
    expect(scan(s, [craft(0, -4000)], reach, ridge)).toHaveLength(1)
    expect(scan({ ...s, y: 3000 }, [craft(0, -10000, 3000)], reach, ridge)).toHaveLength(1)
  })
  it('lists the nearest first', () => {
    const list = [craft(0, -9000), { ...craft(0, -3000), id: 'b' }]
    expect(scan(s, list, reach, flat).map((c) => c.id)).toEqual(['b', 'a'])
  })
})

describe('aircraft of the mission', () => {
  const targets = (gone?: string) =>
    rangeTargets().map(({ id, kind }) => ({ id, kind, destroyed: id === gone }))
  it('are the drones that still fly, never targets on the ground', () => {
    expect(airTraffic(s, {})).toEqual([])
    const all = airTraffic(s, { targets: targets() })
    expect(all.map((c) => c.name)).toEqual(['DRONE 1', 'DRONE 2', 'DRONE 3'])
    const { x, y, z, vx, vy, vz } = droneAt(0, s.time)
    expect(all[0]).toMatchObject({ x, y, z })
    expect(all[0].speed).toBeCloseTo(Math.hypot(vx, vy, vz))
    expect(airTraffic(s, { targets: targets('drone-2') }).map((c) => c.id)).toEqual([
      'drone-1',
      'drone-3',
    ])
  })
  it('include the leader and the wingman', () => {
    const lead = leaderAt(s.time)
    expect(airTraffic(s, { leader: true })).toMatchObject([
      { name: 'LEADER', x: lead.x, y: lead.y, z: lead.z, speed: lead.speed },
    ])
    expect(airTraffic(s, { wingman: { ...s, x: 32, y: 1003 } })).toMatchObject([
      { name: 'WINGMAN', x: 32, y: 1003 },
    ])
  })
  it('include airliners in the circuit of an airport nearby', () => {
    const strip = circuit('EDDB').strip
    const over = { ...s, x: strip.start[0], z: strip.start[1] }
    const times = Array.from({ length: 60 }, (_, i) => i * 10)
    const seen = times.map((time) => airTraffic({ ...over, time }, { germany: true }))
    expect(seen.some((list) => list.length === 1)).toBe(true)
    // On the ground nothing shows.
    expect(seen.some((list) => list.length === 0)).toBe(true)
    for (const [i, list] of seen.entries())
      for (const jet of list) {
        const p = circuit('EDDB').at(times[i])
        expect(jet.y).toBeCloseTo(airports.EDDB.height + p.y, 0)
        expect(Math.hypot(jet.x - over.x, jet.z - over.z)).toBeCloseTo(Math.hypot(p.x, p.z), 0)
        expect(jet.speed).toBeGreaterThan(30)
        expect(jet.speed).toBeLessThan(200)
      }
    expect(airTraffic({ ...s, x: over.x + 40000, z: over.z }, { germany: true })).toEqual([])
  })
})
