import type { FlightState } from '../contracts'
import { leaderAt } from '../missions/formation'
import { rangeTargets } from '../missions/range'
import { circuit } from '../world/airportRoutes'
import { airportCodes, airports, axis, type AirportCode } from '../world/airports'
import { mile, radius } from './scope'

// A plain search radar. It only reads the flight and has no way to the weapons.
// World metres, metres per second and radians.

/** Another aircraft in the air. */
export type Craft = { id: string; name: string; x: number; y: number; z: number; speed: number }
export type Contact = Craft & {
  /** From the nose in the horizontal plane, positive to the right. */
  azimuth: number
  distance: number
  /** Place on the scope in pixels from its centre. */
  u: number
  v: number
}
type Pose = Pick<FlightState, 'x' | 'y' | 'z' | 'heading' | 'pitch'>

const cone = Math.PI / 6
/** Whether the ground leaves a line of sight. Looks every 150 m, at most 200 times. */
function clear(s: Pose, to: Craft, distance: number, ground: (x: number, z: number) => number) {
  const count = Math.min(200, Math.ceil(distance / 150))
  for (let i = 1; i < count; i++) {
    const f = i / count
    if (ground(s.x + (to.x - s.x) * f, s.z + (to.z - s.z) * f) > s.y + (to.y - s.y) * f) return false
  }
  return true
}

/**
 * What the radar sees ahead, nearest first. `range` in nautical miles, `azimuth` is
 * half the width of the search. It covers 30 degrees above and below the nose and
 * stays level in a turn.
 */
export function scan(
  s: Pose,
  traffic: readonly Craft[],
  { range, azimuth }: { range: number; azimuth: number },
  ground: (x: number, z: number) => number,
): Contact[] {
  const found: Contact[] = []
  for (const craft of traffic) {
    const dx = craft.x - s.x,
      dy = craft.y - s.y,
      dz = craft.z - s.z
    const distance = Math.hypot(dx, dy, dz)
    if (distance > range * mile) continue
    const bearing = Math.atan2(dx, -dz) - s.heading
    const off = Math.atan2(Math.sin(bearing), Math.cos(bearing))
    if (Math.abs(off) > azimuth) continue
    if (Math.abs(Math.atan2(dy, Math.hypot(dx, dz)) - s.pitch) > cone) continue
    if (!clear(s, craft, distance, ground)) continue
    found.push({
      ...craft,
      azimuth: off,
      distance,
      u: (off / azimuth) * radius,
      v: radius - (2 * radius * distance) / (range * mile),
    })
  }
  return found.sort((a, b) => a.distance - b.distance)
}

const drones = new Map(
  rangeTargets().flatMap(({ id, orbit }) => (orbit ? [[id, orbit] as const] : [])),
)
/** Airliners fly only while the airport is drawn, see world/runwayLayer.ts. */
const drawn = 19000
const circuits = airportCodes.map((code) => ({ code, route: undefined as Route | undefined }))
type Route = ReturnType<typeof circuit> & { code: AirportCode }

function airliner({ route }: { route?: Route }, time: number): Craft | undefined {
  const { strip, at, code } = route!
  const { dx, dz, length } = axis(strip)
  const place = (time: number) => {
    const p = at(time)
    return {
      x: strip.start[0] + (dx * p.x - dz * p.z) / length,
      y: airports[code].height + p.y,
      z: strip.start[1] + (dz * p.x + dx * p.z) / length,
      up: p.y,
    }
  }
  const now = place(time),
    next = place(time + 0.1)
  // On the runway it is no target for a radar that looks for aircraft in the air.
  if (now.up < 15) return undefined
  const speed = Math.hypot(next.x - now.x, next.y - now.y, next.z - now.z) / 0.1
  return { id: 'airliner-' + code, name: 'TRAFFIC ' + code, x: now.x, y: now.y, z: now.z, speed }
}

/** Every other aircraft that the game really flies at this moment. */
export function airTraffic(
  s: Pick<FlightState, 'time' | 'x' | 'z'>,
  {
    targets = [],
    leader,
    wingman,
    germany,
  }: {
    /** Targets of the weapons, among them the drones. */
    targets?: readonly { id: string; destroyed: boolean }[]
    leader?: boolean
    wingman?: Pick<FlightState, 'x' | 'y' | 'z' | 'speed'>
    germany?: boolean
  },
): Craft[] {
  const list: Craft[] = []
  for (const { id, destroyed } of targets) {
    const orbit = drones.get(id)
    if (destroyed || !orbit) continue
    const { x, y, z, vx, vy, vz } = orbit(s.time)
    list.push({ id, name: id.toUpperCase().replace('-', ' '), x, y, z, speed: Math.hypot(vx, vy, vz) })
  }
  if (leader) {
    const { x, y, z, speed } = leaderAt(s.time)
    list.push({ id: 'leader', name: 'LEADER', x, y, z, speed })
  }
  if (wingman) {
    const { x, y, z, speed } = wingman
    list.push({ id: 'wingman', name: 'WINGMAN', x, y, z, speed })
  }
  if (germany)
    for (const entry of circuits) {
      const { start, finish } = airports[entry.code].strips[0]
      const gap = Math.hypot((start[0] + finish[0]) / 2 - s.x, (start[1] + finish[1]) / 2 - s.z)
      if (gap > drawn) continue
      entry.route ??= { ...circuit(entry.code), code: entry.code }
      const jet = airliner(entry, s.time)
      if (jet) list.push(jet)
    }
  return list
}
