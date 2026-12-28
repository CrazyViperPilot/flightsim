import airports from './airfields.json'
import type { Departure, Position } from './germany'
export { airports }
export type AirportCode = keyof typeof airports
export const airportCodes = Object.keys(airports) as AirportCode[]
export type Strip = (typeof airports)[AirportCode]['strips'][number]

// Coordinates are projected metres from the map origin. Use the projected
// centreline for both heading and paint, including at the edges of the map.
export function axis({ start, finish }: Strip) {
  const dx = finish[0] - start[0],
    dz = finish[1] - start[1]
  const length = Math.hypot(dx, dz)
  return { dx, dz, length, heading: Math.atan2(dx, -dz) }
}

// Schematic apron beside the longest strip. Coordinates in metres along the
// centreline from its low end (u) and out towards the terminal (v).
export function apronPlan(code: AirportCode) {
  const strip = airports[code].strips[0]
  const { dx, dz, length, heading } = axis(strip)
  const side = ['EDDB', 'EDDF', 'EDDH', 'EDDP', 'EDDS', 'EDDN', 'EDDW', 'EDXW'].includes(code) ? -1 : 1
  // Leave the secondary runways clear at crossing fields.
  const fraction = code === 'EDDK' ? 0.32 : code === 'EDXW' ? 0.26 : code === 'EDDH' ? 0.4 : 0.5
  const centre = length * fraction
  const gates = length >= 3000 ? 9 : length >= 2400 ? 5 : 3
  const half = gates * 31 + 96
  function position(u: number, v: number) {
    return {
      x: strip.start[0] + (dx * u - side * dz * v) / length,
      z: strip.start[1] + (dz * u + side * dx * v) / length,
    }
  }
  return { centre, gates, half, side, heading, length, position }
}
export const taxiOffset = 130,
  apronOffset = 192

export function depart(airport: AirportCode, apron = false): Departure {
  const { position, centre, heading } = apronPlan(airport)
  return {
    airport,
    apron,
    ...position(apron ? centre + 90 : 70, apron ? apronOffset : 0),
    heading: ((heading * 180) / Math.PI + (apron ? 540 : 360)) % 360,
  }
}

export function stripDistance(s: Position, strip: Strip) {
  const x = s.x - strip.start[0],
    z = s.z - strip.start[1]
  const { dx, dz, length } = axis(strip)
  const t = Math.min(1, Math.max(0, (x * dx + z * dz) / (length * length)))
  return Math.hypot(x - dx * t, z - dz * t)
}

// Only project a planar shadow onto the level ground beside a runway.
export function fieldHeight(s: Position & { y: number }) {
  for (const code of airportCodes) {
    const { height, strips } = airports[code]
    if (s.y < height || s.y > height + 43) continue
    if (strips.some((strip) => stripDistance(s, strip) < 410)) return height
  }
}

export function airportHint(s: Position & { grounded: boolean }) {
  let nearest = 3500,
    label
  for (const code of airportCodes) {
    const field = airports[code]
    if (
      s.grounded &&
      stripDistance(s, field.strips[0]) < 410 &&
      field.strips.every((strip) => stripDistance(s, strip) > strip.width / 2)
    ) {
      return (
        code + ' · ' + field.name + ' · Rollen zur ' + field.strips[0].low + ' · Q/E lenken · B bremsen'
      )
    }
    for (const { start, finish, low, high } of field.strips) {
      const d1 = Math.hypot(s.x - start[0], s.z - start[1])
      const d2 = Math.hypot(s.x - finish[0], s.z - finish[1])
      if (Math.min(d1, d2) >= nearest) continue
      nearest = Math.min(d1, d2)
      label = code + ' · ' + airports[code].name + ' · ' + low + '/' + high
    }
  }
  if (label)
    return (
      label + (s.grounded ? ' · W Schub · ↓ ab 150 kt' : ' · ' + (nearest / 1000).toFixed(1) + ' km')
    )
}
