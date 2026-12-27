import type { FlightState } from '../contracts'
import { bridge, roadHeight, roadEnd } from './bridgeLayout'

/** Obstacle geometry in world metres (+X east, +Y up, -Z north). */
export type ObstacleId =
  `hangar-${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}` | 'tower' | 'service-1' | 'service-2' | 'bridge'
export interface ObstacleCollision {
  id: ObstacleId
  /** First contact, interpolated from previous (0) to current (1). */
  time: number
}

type Vec = readonly [number, number, number]
type Box = { id: ObstacleId; center: Vec; half: Vec }
const obstacles: Box[] = [
  ...Array.from({ length: 8 }, (_, i): Box => ({
    id: `hangar-${i + 1}` as ObstacleId,
    center: [254, 29.5, 420 + i * 115],
    half: [28.7, 9.5, 40], // includes fascia, portal and roof projections
  })),
  { id: 'tower', center: [-114, 23.5, 690], half: [11, 4.5, 13] }, // base
  { id: 'tower', center: [-114, 35, 690], half: [5.2, 8, 5.2] }, // shaft
  { id: 'tower', center: [-114, 47.5, 690], half: [10.5, 5.5, 10.5] }, // cab
  { id: 'tower', center: [-114, 60, 690], half: [3.1, 8.5, 3.1] }, // mast
  { id: 'service-1', center: [-98, 21.85, 662], half: [1.5, 1.5, 3.5] },
  { id: 'service-2', center: [-91, 21.85, 715], half: [1.5, 1.5, 3.5] },
]

// The truss walls and overhead bracing are solid envelopes. The roadway
// between them is clear. Short sections follow the gradient of each ramp.
const bridgeObstacles: Box[] = []
function bridgeBox(x: number, y: number, z: number, half: Vec) {
  bridgeObstacles.push({ id: 'bridge', center: [bridge.x + x, y, bridge.z + z], half })
}
const { deckY, halfLength, halfWidth, deckThickness, trussHalf, top } = bridge
bridgeBox(0, deckY - deckThickness / 2, 0, [halfLength, deckThickness / 2 + 0.15, halfWidth])
bridgeBox(0, top, 0, [trussHalf, 0.5, halfWidth])
for (const side of [-1, 1]) {
  bridgeBox(0, (top + deckY) / 2, side * 7.25, [trussHalf + 0.5, (top - deckY) / 2 + 0.8, 0.8])
  bridgeBox(0, deckY + 0.6, side * 7.4, [halfLength, 0.6, 0.28])
  for (const i of [1, 2]) bridgeBox(side * i * bridge.pierSpacing, deckY - 4.5, 0, [2, 4.5, 6.6])
  for (let x = halfLength + 1; x < roadEnd; x += 2) {
    const y = roadHeight(x)
    bridgeBox(x * side, y - 1, 0, [1, 1.35, halfWidth])
    for (const edge of [-1, 1]) bridgeBox(x * side, y + 0.6, edge * 7.4, [1, 0.82, 0.28])
  }
}

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const angleLerp = (a: number, b: number, t: number) =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t

// Local boxes follow the model's nose probe, wing, tailplanes and vertical fin.
// The datum lies aft of centre. A single wing-width box would hit empty apron.
const airframe: { center: Vec; half: Vec }[] = [
  { center: [0, 0, -1.6], half: [0.85, 0.88, 7.45] },
  { center: [0, 0, 1.65], half: [5.05, 0.18, 1.65] },
  { center: [0, 0, -0.75], half: [2.6, 0.18, 1.05] },
  { center: [0, 0, 4.65], half: [2.9, 0.25, 1.35] },
  { center: [0, 1.9, 4.1], half: [0.16, 1.3, 1.28] },
]
const worldAxes: Vec[] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
]
function aircraftAxes(s: FlightState): [Vec, Vec, Vec] {
  const h = s.heading,
    p = s.pitch,
    r = s.roll
  const right: Vec = [Math.cos(h), 0, Math.sin(h)]
  const aft: Vec = [-Math.sin(h) * Math.cos(p), -Math.sin(p), Math.cos(h) * Math.cos(p)]
  const up: Vec = [-Math.sin(h) * Math.sin(p), Math.cos(p), Math.cos(h) * Math.sin(p)]
  const cr = Math.cos(r),
    sr = Math.sin(r)
  return [
    [right[0] * cr - up[0] * sr, right[1] * cr - up[1] * sr, right[2] * cr - up[2] * sr],
    [right[0] * sr + up[0] * cr, right[1] * sr + up[1] * cr, right[2] * sr + up[2] * cr],
    aft,
  ]
}

function overlaps(s: FlightState, box: Box): boolean {
  // Most taxi samples are nowhere near a building. Reject before allocating SAT axes.
  if (
    Math.abs(s.x - box.center[0]) > box.half[0] + 10 ||
    Math.abs(s.y - box.center[1]) > box.half[1] + 10 ||
    Math.abs(s.z - box.center[2]) > box.half[2] + 10
  )
    return false
  const axes = aircraftAxes(s)
  const delta: Vec = [s.x - box.center[0], s.y - box.center[1], s.z - box.center[2]]
  // Separating-axis tests scale equally on both sides, including parallel axes.
  const candidates = [...axes, ...worldAxes, ...axes.flatMap((a) => worldAxes.map((q) => cross(a, q)))]
  return airframe.some(({ center, half }) => {
    const [x, y, z] = center
    const offset: Vec = [
      delta[0] + x * axes[0][0] + y * axes[1][0] + z * axes[2][0],
      delta[1] + x * axes[0][1] + y * axes[1][1] + z * axes[2][1],
      delta[2] + x * axes[0][2] + y * axes[1][2] + z * axes[2][2],
    ]
    for (const axis of candidates) {
      const planeRadius =
        half[0] * Math.abs(dot(axis, axes[0])) +
        half[1] * Math.abs(dot(axis, axes[1])) +
        half[2] * Math.abs(dot(axis, axes[2]))
      const boxRadius =
        box.half[0] * Math.abs(axis[0]) +
        box.half[1] * Math.abs(axis[1]) +
        box.half[2] * Math.abs(axis[2])
      if (Math.abs(dot(offset, axis)) > planeRadius + boxRadius) return false
    }
    return true
  })
}

function pose(a: FlightState, b: FlightState, t: number): FlightState {
  return {
    ...b,
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
    heading: angleLerp(a.heading, b.heading, t),
    pitch: lerp(a.pitch, b.pitch, t),
    roll: angleLerp(a.roll, b.roll, t),
  }
}

/** Swept, oriented F-16 envelope against airfield structures, parked vehicles and the bridge. */
export function detectObstacleCollision(
  previous: FlightState,
  current: FlightState,
): ObstacleCollision | null {
  // Keep the airport and remote bridge broad-phase checks separate. Most
  // flights and all ordinary taxi samples never enter either candidate set.
  const airportNearby = !(
    Math.max(previous.x, current.x) < -150 ||
    Math.min(previous.x, current.x) > 330 ||
    Math.max(previous.y, current.y) < 0 ||
    Math.min(previous.y, current.y) > 95 ||
    Math.max(previous.z, current.z) < 340 ||
    Math.min(previous.z, current.z) > 1330
  )
  const bridgeNearby = !(
    Math.max(previous.x, current.x) < bridge.x - roadEnd - 12 ||
    Math.min(previous.x, current.x) > bridge.x + roadEnd + 12 ||
    Math.max(previous.y, current.y) < 14 ||
    Math.min(previous.y, current.y) > bridge.top + 12 ||
    Math.max(previous.z, current.z) < bridge.z - bridge.halfWidth - 12 ||
    Math.min(previous.z, current.z) > bridge.z + bridge.halfWidth + 12
  )
  if (!airportNearby && !bridgeNearby) return null
  const distance = Math.hypot(current.x - previous.x, current.y - previous.y, current.z - previous.z)
  const turn =
    Math.abs(angleLerp(previous.heading, current.heading, 1) - previous.heading) +
    Math.abs(current.pitch - previous.pitch) +
    Math.abs(angleLerp(previous.roll, current.roll, 1) - previous.roll)
  // Bound translation plus rotation of the aircraft's farthest corner per sample.
  const steps = Math.max(1, Math.ceil((distance + turn * 9.5) / 0.45))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const at = i === 0 ? previous : i === steps ? current : pose(previous, current, t)
    if (airportNearby) for (const box of obstacles) if (overlaps(at, box)) return { id: box.id, time: t }
    if (bridgeNearby)
      for (const box of bridgeObstacles) if (overlaps(at, box)) return { id: box.id, time: t }
  }
  return null
}
