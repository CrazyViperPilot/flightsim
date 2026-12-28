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

export function depart(airport: AirportCode): Departure {
  const strip = airports[airport].strips[0]
  const { dx, dz, length, heading } = axis(strip)
  return {
    airport,
    x: strip.start[0] + (dx * 70) / length,
    z: strip.start[1] + (dz * 70) / length,
    heading: ((heading * 180) / Math.PI + 360) % 360,
  }
}

// Only project a planar shadow onto the level ground beside a runway.
export function fieldHeight(s: Position & { y: number }) {
  for (const code of airportCodes) {
    const { height, strips } = airports[code]
    if (s.y < height || s.y > height + 43) continue
    for (const strip of strips) {
      const x = s.x - strip.start[0],
        z = s.z - strip.start[1]
      const { dx, dz, length } = axis(strip)
      const t = Math.min(1, Math.max(0, (x * dx + z * dz) / (length * length)))
      if (Math.hypot(x - dx * t, z - dz * t) < 120) return height
    }
  }
}

export function airportHint(s: Position & { grounded: boolean }) {
  let nearest = 3500,
    label
  for (const code of airportCodes) {
    for (const { start, finish, low, high } of airports[code].strips) {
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
