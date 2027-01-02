// Geometry of the two screens, of the round map and of the square radar scope,
// without rendering. Pixels of the screen canvas from the centre of the scope, X to the
// right and Y down. World in metres, angles in radians.

export const mile = 1852
/** Half the width of both scopes in pixels. */
export const radius = 151
/** Centre of the scopes above the middle of the screen, in pixels. */
export const rise = 16
/** The screen canvas has 2048 px per 1.07 m. */
export const perMetre = 2048 / 1.07

export const sides = ['left', 'right'] as const
export type Side = (typeof sides)[number]
/** Actions start with this, as in mfdL14, mfdRbrt+, mfdLcon- and mfdL:31 for a target. */
export const prefix: Record<Side, string> = { left: 'mfdL', right: 'mfdR' }

/** Distance between two keys in pixels. */
const pitch = 115
/** Middle of the label of a key. */
export function labelAt(key: number): [x: number, y: number] {
  if (key <= 5) return [(key - 3) * pitch, -218]
  if (key <= 10) return [196, (key - 8) * pitch]
  if (key <= 15) return [Math.max(-196, (13 - key) * pitch), 218]
  return [-196, (18 - key) * pitch]
}

export type Spot = readonly [u: number, v: number]
type View = { x: number; z: number; heading: number }

/** `range` is the distance from the centre to the rim in nautical miles. */
export function mapView(s: View, range: number, northUp: boolean, depressed: boolean) {
  const scale = radius / (mile * range)
  const turn = northUp ? 0 : -s.heading
  const cos = Math.cos(turn),
    sin = Math.sin(turn)
  // With more to see ahead the aircraft moves back, against its direction of flight.
  const back = depressed ? 0.6 * radius : 0
  const own: Spot = northUp ? [-back * Math.sin(s.heading), back * Math.cos(s.heading)] : [0, back]
  return {
    radius,
    scale,
    turn,
    /** Place of the aircraft. */
    own,
    project(x: number, z: number): Spot {
      const dx = (x - s.x) * scale,
        dy = (z - s.z) * scale
      return [own[0] + dx * cos - dy * sin, own[1] + dx * sin + dy * cos]
    },
    /** The same point, or where the line from the aircraft to it meets the rim. */
    hold([u, v]: Spot): { at: Spot; outside: boolean } {
      if (Math.hypot(u, v) <= radius) return { at: [u, v], outside: false }
      const [x, y] = own
      const dx = u - x,
        dy = v - y
      const a = dx * dx + dy * dy,
        b = x * dx + y * dy,
        c = x * x + y * y - radius * radius
      const f = (-b + Math.sqrt(b * b - a * c)) / a
      return { at: [x + f * dx, y + f * dy], outside: true }
    },
  }
}
export type MapView = ReturnType<typeof mapView>

/** Distance within which a click still counts for a target, in pixels. */
const near = 42
export function nearest<T extends { u: number; v: number }>(list: readonly T[], u: number, v: number) {
  let best: T | undefined,
    closest = near
  for (const item of list) {
    const distance = Math.hypot(item.u - u, item.v - v)
    if (distance >= closest) continue
    best = item
    closest = distance
  }
  return best
}
