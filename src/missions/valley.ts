import { bridge } from '../world/bridgeLayout'
import type { FlightState } from '../contracts'

export type Point = [number, number, number]
// The route runs north. Its rings are vertical X/Y circles at fixed Z stations.
export const valley: Point[] = [
  [0, 350, -1600],
  [-260, 305, -4200],
  [bridge.x, 231, bridge.z],
  [64, 305, -7000],
  [370, 340, -9400],
  [-125, 310, -13000],
]
export const gateRadius = 160
export const ceiling = 500
type Position = Pick<FlightState, 'x' | 'y' | 'z'>
export function crossGate(a: Position, b: Position, [x, y, z]: Point) {
  if (a.z <= z || b.z > z) return
  const t = (a.z - z) / (a.z - b.z)
  const error = Math.hypot(a.x + (b.x - a.x) * t - x, a.y + (b.y - a.y) * t - y)
  return { error, t, points: error > gateRadius ? 0 : Math.round(100 - 60 * (error / gateRadius) ** 2) }
}

// The next ring switches as the nose crosses the plane. Reconstruct the
// current gate from the replay position instead of using the live index.
export function valleyIndex(z: number) {
  const next = valley.findIndex((point) => point[2] < z)
  return next < 0 ? valley.length : next
}
export function valleyHint(s: FlightState, index: number, ground: number, xr: boolean) {
  const target = valley[index]
  if (!target) return 'Ziel'
  const agl = Math.round(s.y - ground)
  if (agl > 455)
    return xr ? 'HÖHE · ' + agl + ' / 500 M' : 'Höhe reduzieren · ' + agl + ' / 500 m über Grund'
  if (agl < 65) return xr ? 'STEIGEN · ' + agl + ' M' : 'Steigen · ' + agl + ' m über Grund'
  const course = (Math.round((Math.atan2(target[0] - s.x, s.z - target[2]) * 180) / Math.PI) + 360) % 360
  const distance = Math.hypot(s.x - target[0], s.z - target[2], s.y - target[1])
  const label = target[2] === bridge.z ? 'Brücke' : 'Ring'
  const dir = String(course).padStart(3, '0') + '°'
  const range = distance >= 1000 ? (distance / 1000).toFixed(1) + ' km' : Math.round(distance) + ' m'
  return (
    label +
    ' ' +
    (index + 1) +
    '/' +
    valley.length +
    ' · ' +
    dir +
    ' · ' +
    range +
    (xr ? '' : ' · ' + agl + ' m über Grund')
  )
}
