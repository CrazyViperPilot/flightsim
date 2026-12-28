import { halfDepth, halfWidth, type Position } from './germany'
import { airports, airportCodes, axis } from './airports'
import { cityNames, sites } from './citySites'

// The map paints quadratic curves through the midpoints of successive
// segments. Sample the identical curve so a deck meets its road at both banks.
export function roadLine(points: Uint16Array) {
  const x = (i: number) => points[i] * 16 - halfWidth
  const z = (i: number) => points[i + 1] * 16 - halfDepth
  const line: Position[] = [{ x: x(0), z: z(0) }]
  for (let i = 2; i + 2 < points.length; i += 2) {
    const from = line[line.length - 1]
    const cx = x(i),
      cz = z(i)
    const endX = (cx + x(i + 2)) * 0.5,
      endZ = (cz + z(i + 2)) * 0.5
    // Keep the error of each chord below two metres.
    const n = Math.max(
      1,
      Math.ceil(Math.sqrt(Math.hypot(from.x - 2 * cx + endX, from.z - 2 * cz + endZ) / 8)),
    )
    for (let k = 1; k <= n; k++) {
      const t = k / n,
        u = 1 - t
      line.push({
        x: from.x * u * u + 2 * cx * t * u + endX * t * t,
        z: from.z * u * u + 2 * cz * t * u + endZ * t * t,
      })
    }
  }
  line.push({ x: x(points.length - 2), z: z(points.length - 2) })
  return line
}

export type Crossing = { a: Position; b: Position; width: number; length: number }
type IsWater = (x: number, z: number) => boolean | undefined

// A crossing requires land at both ends. Never infer a span from a path
// ending in open water or at the edge of the loaded mask.
export function crossings(line: Position[], width: number, centre: Position, water: IsWater) {
  const spans: Crossing[] = []
  let dry: Position | undefined
  let wet: Position[] = []
  function finish(b: Position) {
    if (!dry || !wet.length) return
    const a = dry,
      dx = b.x - a.x,
      dz = b.z - a.z
    const length = Math.hypot(dx, dz)
    if (length < 14 || length > 1100) return
    // Long routes following a riverbank or a tight bend are not bridges.
    if (wet.some((p) => Math.abs((p.x - a.x) * dz - (p.z - a.z) * dx) > length * Math.max(15, width)))
      return
    const x = (a.x + b.x) * 0.5,
      z = (a.z + b.z) * 0.5
    if (Math.hypot(x - centre.x, z - centre.z) > 6000) return
    // A7 under the Elbe in Hamburg. A coarse line crossing a water mask
    // does not distinguish the road tunnel from a surface crossing.
    if (width === 34 && Math.hypot(x + 40713, z + 260356) < 1050) return
    for (const code of airportCodes)
      for (const strip of airports[code].strips) {
        const vx = x - strip.start[0],
          vz = z - strip.start[1]
        const axisLine = axis(strip)
        const t = Math.max(0, Math.min(1, (vx * axisLine.dx + vz * axisLine.dz) / axisLine.length ** 2))
        if (Math.hypot(vx - t * axisLine.dx, vz - t * axisLine.dz) < 250 + length * 0.5) return
      }
    if (cityNames.some((k) => Math.hypot(x - sites[k].x, z - sites[k].z) < 2550 + length * 0.5)) return
    spans.push({ a, b, width, length })
  }
  function probe(x: number, z: number) {
    const value = water(x, z)
    if (value) {
      if (dry) wet.push({ x, z })
      return
    }
    const p = value === false ? { x, z } : undefined
    if (p && wet.length) finish(p)
    dry = p
    if (wet.length) wet = []
  }
  probe(line[0].x, line[0].z)
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i]
    if (
      Math.min(a.x, b.x) > centre.x + 6750 ||
      Math.max(a.x, b.x) < centre.x - 6750 ||
      Math.min(a.z, b.z) > centre.z + 6750 ||
      Math.max(a.z, b.z) < centre.z - 6750
    ) {
      dry = undefined
      wet = []
      continue
    }
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 6)
    for (let j = 1; j <= n; j++) probe(a.x + ((b.x - a.x) * j) / n, a.z + ((b.z - a.z) * j) / n)
  }
  return spans
}
