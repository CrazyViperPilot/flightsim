import { missions, route } from '../missions'
import { formationId } from '../missions/formation'
import { rangeCenter, rangeId, rangeTargets } from '../missions/range'
import { valley } from '../missions/valley'
import { airportCodes, airports, axis } from '../world/airports'
import { bridge } from '../world/bridgeLayout'
import {
  aboveClouds,
  cities,
  cloudApproach,
  coordinates,
  landscapes,
  type Position,
} from '../world/germany'
import type { Group, Plan, Runway, Steerpoint } from './ufc'

// Steerpoints and runways of each map, in world metres. Only places that the
// game already has. The numbers stay the same in every mission of a map.

const label = (name: string) => name.toUpperCase().slice(0, 24)
const numbered = (
  group: Group,
  from: number,
  places: { name: string; x: number; z: number; y?: number }[],
) => places.map((place, i): Steerpoint => ({ ...place, group, number: from + i }))

function germany(): Plan {
  const towns = Object.entries(cities).map(([name, [x, z]]) => ({ name: label(name), x, z }))
  const fields = airportCodes.map((code) => {
    const { start, finish } = airports[code].strips[0]
    return {
      name: label(code + ' ' + airports[code].name),
      x: (start[0] + finish[0]) / 2,
      z: (start[1] + finish[1]) / 2,
      y: airports[code].height,
    }
  })
  const sites = Object.entries(landscapes)
    // Clouds are not a place on the ground.
    .filter(([name]) => name !== cloudApproach && name !== aboveClouds)
    .map(([name, [x, z]]) => ({ name: label(name.split(' · ').at(-1)!), x, z }))
  const runways = airportCodes.flatMap((code) =>
    airports[code].strips.flatMap((strip): Runway[] => {
      const { heading, length } = axis(strip)
      const { height } = airports[code]
      const end = (name: string, [x, z]: number[], heading: number) => ({
        name: code + ' ' + name,
        x,
        z,
        height,
        heading,
        length,
      })
      return [end(strip.low, strip.start, heading), end(strip.high, strip.finish, heading + Math.PI)]
    }),
  )
  return {
    channel: 'TOWER',
    points: [
      ...numbered('CITY', 1, towns),
      ...numbered('AIRPORT', 101, fields),
      ...numbered('SITE', 201, sites),
    ],
    runways,
    position: (s: Position) => coordinates(s).split(' · '),
  }
}

/** Half the length of the training runway 18/36 and the height of its field. */
const half = 1500,
  level = 20
function training(id: number): Plan {
  const rings = (points: typeof valley, name: string) =>
    points.map(([x, y, z], i) => ({ name: name + ' ' + (i + 1), x, y, z }))
  const targets = rangeTargets()
    .filter((target) => !target.orbit)
    .map(({ id, x, y, z }) => ({ name: label(id.replace('-', ' ')), x: x!, y, z: z! }))
  return {
    channel: id === formationId ? 'WINGMAN' : id === rangeId ? 'RANGE' : 'TOWER',
    points: [
      ...numbered('PLACE', 1, [
        { name: 'RWY 36', x: 0, z: 0, y: level },
        { name: 'BRIDGE', x: bridge.x, z: bridge.z, y: bridge.deckY },
        { name: 'RANGE', ...rangeCenter, y: level },
      ]),
      ...numbered('RING', 11, rings(valley, 'RING')),
      ...numbered('NAV', 21, rings(route, 'NAV')),
      ...numbered('TARGET', 31, targets),
    ],
    runways: [
      { name: 'RWY 36', x: 0, z: half, height: level, heading: 0, length: 2 * half },
      { name: 'RWY 18', x: 0, z: 0 - half, height: level, heading: Math.PI, length: 2 * half },
    ],
  }
}

export const flightPlan = (mission: number): Plan =>
  missions[mission].spawn === 'germany' ? germany() : training(mission)
