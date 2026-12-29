import type { Position } from './germany'
export type RouteLine = { id: number; line: Position[] }
export type Section = {
  x: number
  z: number
  dx: number
  dz: number
  start: number
  end: number
  id: number
}
export const extent = 6100
// Absolute distance along the entire BKG curve, even for the parts outside
// the local terrain tile. This keeps the traffic phase stable on recentering.
export function routeSections(
  roads: RouteLine[],
  east: number,
  south: number,
  clear: (x: number, z: number) => boolean,
) {
  const sections: Section[] = []
  for (const { id, line } of roads) {
    let start = 0
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1],
        b = line[i]
      const length = Math.hypot(b.x - a.x, b.z - a.z)
      if (!length) continue
      if (
        Math.min(a.x, b.x) < east + extent &&
        Math.max(a.x, b.x) > east - extent &&
        Math.min(a.z, b.z) < south + extent &&
        Math.max(a.z, b.z) > south - extent
      ) {
        const dx = (b.x - a.x) / length,
          dz = (b.z - a.z) / length
        const n = Math.ceil(length / 24)
        for (let j = 0; j < n; j++) {
          const d = (j * length) / n,
            x = a.x + d * dx,
            z = a.z + d * dz
          const cx = x + (dx * length) / (2 * n),
            cz = z + (dz * length) / (2 * n)
          if (Math.hypot(cx - east, cz - south) > extent || !clear(cx, cz)) continue
          sections.push({ x, z, dx, dz, start: start + d, end: start + ((j + 1) * length) / n, id })
        }
      }
      start += length
    }
  }
  return sections
}
