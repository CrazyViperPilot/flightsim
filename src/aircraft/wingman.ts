import * as T from 'three'
import type { createAircraft } from './index'
import { leaderAt } from '../missions/formation'
import type { Day } from '../missions'
import type { FlightState } from '../contracts'

// Sample the same time-stamped trace in flight and during replay. Use the
// initial tangent until enough history exists, including after trace trimming.
export function wingmanAt(
  s: FlightState,
  frames: readonly FlightState[],
  ground: (x: number, z: number) => number,
) {
  if (s.grounded || s.crashed) return
  const time = s.time - 0.15
  let lo = 0,
    hi = frames.length - 1
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1
    if (frames[mid].time <= time) lo = mid
    else hi = mid
  }
  const a = frames[lo] ?? s,
    b = frames[hi] ?? a
  const f = a === b ? 0 : Math.min(1, Math.max(0, (time - a.time) / (b.time - a.time)))
  const lerp = (x: number, y: number) => x + (y - x) * f
  const angle = (x: number, y: number) => x + Math.atan2(Math.sin(y - x), Math.cos(y - x)) * f
  const heading = angle(a.heading, b.heading)
  const sin = Math.sin(heading),
    cos = Math.cos(heading)
  const along = Math.min(0, time - a.time) * a.speed
  let x = lerp(a.x, b.x) + 32 * cos + along * sin,
    z = lerp(a.z, b.z) + 32 * sin - along * cos
  if (Math.hypot(x - s.x, z - s.z) < 24) {
    x = s.x + 32 * Math.cos(s.heading)
    z = s.z + 32 * Math.sin(s.heading)
  }
  return {
    ...a,
    x,
    z,
    heading,
    roll: angle(a.roll, b.roll),
    pitch: lerp(a.pitch, b.pitch),
    gearPosition: lerp(a.gearPosition, b.gearPosition),
    brakePosition: lerp(a.brakePosition, b.brakePosition),
    aileron: lerp(a.aileron, b.aileron),
    elevator: lerp(a.elevator, b.elevator),
    rudder: lerp(a.rudder, b.rudder),
    rpm: lerp(a.rpm, b.rpm),
    throttle: lerp(a.throttle, b.throttle),
    y: Math.max(ground(x, z) + 30, lerp(a.y, b.y) + 3),
    time: s.time,
  }
}

// Distant planform, metres around the same datum as the GLB, nose along -Z.
// One opaque draw for the fuselage, swept wings, tailplanes and fin.
function silhouette() {
  const vertices: number[] = []
  for (const side of [-1, 1]) {
    const points = [
      [0, 0, -8.6],
      [0.85, 0, -2.4],
      [0.65, 0, 5.8],
      [0, 0.95, -2],
      [0, -0.8, -1],
      [0, 0.55, 5.8],
      [0, -0.55, 5.8],
      [5, 0, 1.5],
      [5, 0, 2.8],
      [0.8, 0, 3.3],
      [2.9, 0, 4.6],
      [2.8, 0, 6],
    ]
    for (const i of [
      0, 1, 3, 0, 4, 1, 1, 2, 3, 3, 2, 5, 4, 2, 1, 4, 6, 2, 2, 6, 5, 1, 7, 8, 1, 8, 9, 9, 10, 11, 9, 11,
      2,
    ]) {
      const [x, y, z] = points[i]
      vertices.push(side * x, y, z)
    }
  }
  vertices.push(0, 0.3, 1, 0, 3, 4.3, 0, 3, 5.6, 0, 0.3, 1, 0, 3, 5.6, 0, 0.3, 5.5)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.computeVertexNormals()
  return new T.Mesh(geometry, new T.MeshLambertMaterial({ color: 0x87919b, side: T.DoubleSide }))
}

function leadPose(time: number) {
  const p = leaderAt(time)
  const power = 0.32 + p.verticalSpeed * 0.005
  return {
    ...p,
    time,
    rpm: 0.76 + power * 0.32,
    throttle: power,
    gearPosition: 0,
    noseSteer: 0,
    noseCompression: 0,
    leftCompression: 0,
    rightCompression: 0,
    noseSpin: 0,
    leftSpin: 0,
    rightSpin: 0,
    brakePosition: 0,
    rudder: 0,
    aileron: p.roll * 0.055,
    elevator: -0.025 - p.pitch * 0.15,
  }
}

export type Escort = 'leader' | 'wingman' | 'off'
export function createEscort(scene: T.Scene, plane: Awaited<ReturnType<typeof createAircraft>>) {
  const jet = plane.companion()
  // Omit sub-pixel fittings in the low-cost profiles. Never hide a pivot
  // with children: its visibility would also suppress the moving surfaces.
  const fittings: T.Mesh[] = []
  jet.model.traverse((o) => {
    if (
      o instanceof T.Mesh &&
      !o.children.length &&
      /^(IFF|Staticwick|Railnose|Fuselage(Gaskets|Harness|Combiner|Visor|Actuators|Orangetrim)|Nozzlelink|Tail(vent|receiver|marker)|Gearhardware|Slatlip)/i.test(
        o.name.replaceAll('_', ''),
      )
    )
      fittings.push(o)
  })
  const distant = silhouette()
  const root = new T.Group()
  // The player rig uses the pilot's eye. Here the moving origin is the datum.
  jet.model.position.set(0, 0, 0)
  root.add(jet.model, distant, ...jet.lights)
  root.visible = false
  scene.add(root)
  let night = false
  return {
    /** Position relative to the player's jet. Hidden while there is no second one. */
    root,
    configure(mode: Day, wet: boolean, gloom: number) {
      night = mode === 'night'
      jet.setSky(mode, wet, gloom)
    },
    update(
      role: Escort,
      s: FlightState,
      frames: readonly FlightState[],
      ground: (x: number, z: number) => number,
      lightweight: boolean,
    ) {
      const p =
        role === 'leader'
          ? leadPose(s.time)
          : role === 'wingman'
            ? wingmanAt(s, frames, ground)
            : undefined
      root.visible = !!p
      if (!p) return
      root.position.set(p.x - s.x, p.y - s.y, p.z - s.z)
      root.rotation.set(p.pitch, -p.heading, -p.roll, 'YXZ')
      const distance = root.position.length()
      distant.visible = distance > (lightweight ? 95 : 220)
      jet.model.visible = !distant.visible
      jet.lighting(night, true, false)
      if (night)
        for (const light of jet.lights)
          light.scale.setScalar(Math.min(5, Math.max(1.1, distance * 0.016)))
      if (distant.visible) return
      for (const mesh of fittings) mesh.visible = !lightweight || distance < 28
      jet.update(p)
    },
  }
}
