import { airports, apronPlan, axis, type AirportCode } from './airports'

// All distances are metres along X and across Z in the strip's local frame.
// Positive turn angles bend towards +Z. Sample absolute simulation time so
// pause, replay, and unloading an airport never change a vehicle's phase.
function loop(left: number, right: number, near: number, far: number, r: number) {
  const horizontal = right - left - 2 * r,
    vertical = far - near - 2 * r,
    arc = (Math.PI * r) / 2
  const half = horizontal + vertical + arc * 2,
    length = half * 2
  function at(distance: number) {
    const d = ((distance % length) + length) % length
    const reverse = d >= half
    let x, z, angle
    const t = d % half
    if (t < horizontal) {
      x = left + r + t
      z = near
      angle = 0
    } else if (t < horizontal + arc) {
      angle = (t - horizontal) / r
      x = right - r + r * Math.sin(angle)
      z = near + r - r * Math.cos(angle)
    } else if (t < horizontal + arc + vertical) {
      x = right
      z = near + r + t - horizontal - arc
      angle = Math.PI / 2
    } else {
      angle = Math.PI / 2 + (t - horizontal - arc - vertical) / r
      x = right - r + r * Math.sin(angle)
      z = far - r - r * Math.cos(angle)
    }
    return reverse ? { x: left + right - x, z: near + far - z, angle: angle + Math.PI } : { x, z, angle }
  }
  return { length, at }
}

export function serviceRoad({ centre, half }: ReturnType<typeof apronPlan>) {
  const inset = half - 5
  return loop(centre - inset, centre + inset, 215, 373, 15)
}

// Reserve the player's primary runway. A touch-and-go is only flown on
// these separate strips. Elsewhere the circuit is offset over open ground.
const trainingStrips: Partial<Record<AirportCode, string>> = {
  EDDB: '06L',
  EDDF: '07C',
  EDDL: '05L',
  EDDM: '08R',
  EDDP: '08L',
  EDDV: '09R',
}
export function circuit(code: AirportCode) {
  const field = airports[code]
  const secondary = field.strips.find((s) => s.low === trainingStrips[code])
  const strip = secondary ?? field.strips[0]
  const { length } = axis(strip)
  const side = secondary ? (code === 'EDDM' || code === 'EDDV' ? 1 : -1) : -apronPlan(code).side
  const offset = secondary ? 0 : 340
  const speed = 72,
    radius = 1400
  const touchdown = length * 0.16,
    rotation = length * 0.49
  const start = touchdown - 5600,
    end = rotation + 3800
  const route = loop(start - radius, end + radius, 0, radius * 2, radius)
  const duration = route.length / speed
  // Smooth flare and rotation. The integral of a trapezoidal slope gives
  // zero vertical speed on the runway and through both turns.
  const ramp = (d: number, span: number, flare: number) => {
    const top = span - 500,
      slope = 300 / (top - flare / 2)
    if (d <= 0) return 0
    if (d < flare) return (slope * d * d) / (2 * flare)
    if (d <= top - 500) return slope * (d - flare / 2)
    if (d < span) return 300 - (slope * (span - d) ** 2) / 2000
    return 300
  }
  const altitude = (d: number) => ramp(-d, 5600, 310) + ramp(d - (rotation - touchdown), 3800, 460)
  function at(seconds: number) {
    const dist = (((seconds * speed + 4900) % route.length) + route.length) % route.length
    const { x, z, angle } = route.at(dist)
    const delta = route.at(dist + 110).angle - route.at(dist - 110).angle
    const bank = Math.atan2(speed * speed * Math.sin(delta), 9.81 * 220)
    const run = dist - 5600
    const h = altitude(run)
    const pitch = Math.atan2(altitude(run + 12) - altitude(run - 12), 24)
    return {
      x,
      z: side * (z + offset),
      y: 2.55 + h + (secondary ? 0 : 125),
      yaw: -angle * side,
      pitch: pitch + 0.045,
      bank: side * bank,
      gear: secondary ? Math.max(0, Math.min(1, (120 - h) / 60)) : 0,
    }
  }
  return { strip, duration, at, touchdown, rotation }
}
