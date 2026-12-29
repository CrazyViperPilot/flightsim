import * as T from 'three'
import { elevation } from './germany'
import type { Crossing } from './crossings'
import { carGeometry } from './traffic'
import { hash } from './height'

// Bridge-local +X follows the centreline. The origin is at midspan, Y is
// metres above sea level, +Z is the right-hand lane seen along +X.
export function profile({ a, b, width, length }: Crossing, heights: Uint16Array) {
  const x = (a.x + b.x) / 2,
    z = (a.z + b.z) / 2
  const dx = (b.x - a.x) / length,
    dz = (b.z - a.z) / length
  const ground = (u: number, v = 0) => elevation(heights, x + dx * u - dz * v, z + dz * u + dx * v)
  const half = length * 0.5 + 7
  const rise = Math.min(15, 3 + length * 0.035)
  let deck = 0
  for (let i = 0; i <= 12; i++) {
    const u = half * (i / 6 - 1)
    deck = Math.max(deck, ground(u, -width / 2), ground(u, width / 2))
  }
  deck += rise
  const end = half + rise * 7
  const at = (u: number) =>
    Math.abs(u) <= half
      ? deck
      : T.MathUtils.lerp(deck, ground(Math.sign(u) * end) + 0.15, (Math.abs(u) - half) / (end - half))
  // Skip unsuitable topography, where the deck would enter a hillside or
  // a road ramp would be much steeper than the surrounding road.
  if (Math.abs(at(end) - deck) > rise * 1.9 || Math.abs(at(-end) - deck) > rise * 1.9) return
  return { x, z, dx, dz, half, end, deck, width, ground, at }
}
type Span = NonNullable<ReturnType<typeof profile>>

export function riverBridges(parent: T.Object3D, heights: Uint16Array) {
  const concrete = 0xc4bda9,
    steel = 0x456372,
    paint = 0xe6dfc7
  const parts = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 8192)
  const cars = new T.InstancedMesh(carGeometry(), new T.MeshLambertMaterial({ vertexColors: true }), 384)
  cars.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const palette = [0xffe6c6, 0xb64c2e, 0x4981a6, 0xd4e7ef, 0xf2bc5d, 0x537387]
  const pose = new T.Object3D(),
    color = new T.Color()
  parent.add(parts, cars)
  const spans: Span[] = []
  let east = 0,
    south = 0
  function place(
    mesh: T.InstancedMesh,
    s: Span,
    u: number,
    y: number,
    v: number,
    grade: number,
    w: number,
    h: number,
    d: number,
    tint: number,
    reverse = false,
  ) {
    if (mesh.count >= mesh.instanceMatrix.count) return
    pose.position.set(s.x - east + u * s.dx - v * s.dz, y, s.z - south + u * s.dz + v * s.dx)
    pose.rotation.set(0, Math.atan2(-s.dz, s.dx) + (reverse ? Math.PI : 0), grade, 'YXZ')
    pose.scale.set(w, h, d)
    pose.updateMatrix()
    mesh.setMatrixAt(mesh.count, pose.matrix)
    mesh.setColorAt(mesh.count++, color.setHex(tint))
  }
  function draw(s: Span) {
    const { half, end, width, deck, at, ground } = s
    const motorway = width === 34
    function beam(
      a: number,
      h1: number,
      b: number,
      h2: number,
      v: number,
      depth: number,
      thickness: number,
      tint: number,
    ) {
      place(
        parts,
        s,
        (a + b) * 0.5,
        (h1 + h2) * 0.5,
        v,
        Math.atan2(h2 - h1, b - a),
        Math.hypot(b - a, h2 - h1),
        thickness,
        depth,
        tint,
      )
    }
    for (const [a, b] of [
      [-end, -half],
      [-half, half],
      [half, end],
    ]) {
      const y1 = at(a),
        y2 = at(b)
      beam(a, y1 - 1, b, y2 - 1, 0, width, 2, 0x535b61)
      for (const side of [-1, 1]) {
        beam(a, y1 - 1.6, b, y2 - 1.6, side * (width / 2 - 0.6), 1.5, 2.4, steel)
        beam(a, y1 + 0.52, b, y2 + 0.52, side * (width / 2 - 0.34), 0.75, 1.15, concrete)
        beam(a, y1 + 0.08, b, y2 + 0.08, side * (width / 2 - 1.55), 0.28, 0.08, paint)
      }
      if (motorway) beam(a, y1 + 0.34, b, y2 + 0.34, 0, 1.05, 0.82, concrete)
    }
    if (width !== 12)
      for (let u = -half + 4; u < half - 4; u += 16)
        for (const v of motorway ? [-7.6, 7.6] : [0])
          place(parts, s, u, deck + 0.08, v, 0, 6, 0.1, 0.32, paint)
    const cable = motorway && half > 120
    const supports = cable
      ? [-half * 0.58, half * 0.58]
      : Array.from(
          { length: Math.ceil(half / 38) + 1 },
          (_, i) => half * ((2 * i) / Math.ceil(half / 38) - 1),
        )
    for (const u of supports) {
      const bottom = ground(u) - 4
      place(parts, s, u, (bottom + deck) * 0.5 - 1.3, 0, 0, 4, deck - bottom, width * 0.72, concrete)
      if (!cable) continue
      const top = deck + Math.min(76, half * 0.34)
      for (const side of [-1, 1]) {
        const v = side * (width / 2 - 0.72)
        place(parts, s, u, (deck + top) * 0.5, v, 0, 4, top - deck + 5, 2.2, concrete)
        for (let i = 1; i <= 6; i++)
          for (const direction of [-1, 1]) {
            const foot = u + direction * half * 0.069 * i
            beam(
              Math.min(u, foot),
              direction > 0 ? top - 2 * (6 - i) : deck,
              Math.max(u, foot),
              direction > 0 ? deck : top - 2 * (6 - i),
              v,
              0.39,
              0.39,
              paint,
            )
          }
      }
      place(parts, s, u, top - 5, 0, 0, 3, 3, width, concrete)
    }
  }
  function refresh(list: Crossing[], cx: number, cz: number) {
    east = cx
    south = cz
    parts.count = 0
    spans.length = 0
    for (const entry of list) {
      const s = profile(entry, heights)
      if (!s) continue
      draw(s)
      spans.push(s)
    }
    parts.visible = parts.count > 0
    parts.instanceMatrix.needsUpdate = true
    if (parts.instanceColor) parts.instanceColor.needsUpdate = true
    parts.computeBoundingSphere()
  }
  // Motorway vehicles follow their original route across the deck. Other
  // roads and the standalone bridge view keep local bridge traffic.
  function findDeck(x: number, z: number, width: number) {
    for (const s of spans) {
      if (s.width !== width) continue
      const u = (x - s.x) * s.dx + (z - s.z) * s.dz
      if (Math.abs(u) > s.end) continue
      const v = (z - s.z) * s.dx - (x - s.x) * s.dz
      if (Math.abs(v) < Math.max(20, s.half * 0.1)) return { span: s, u }
    }
  }
  const motorwayDeck = (x: number, z: number) => findDeck(x, z, 34)
  const railwayDeck = (x: number, z: number) => findDeck(x, z, 12)
  function update(x: number, z: number, seconds: number, throughTraffic = false) {
    cars.count = 0
    for (const s of spans) {
      // Local roads and railways do not carry the generated bridge cars.
      if (s.width <= 13 || Math.hypot(x - s.x, z - s.z) > 3300) continue
      const motorway = s.width === 34
      if (motorway && throughTraffic) continue
      const amount = Math.max(1, Math.floor(s.end / 55))
      for (const sign of [-1, 1]) {
        const seed = hash(Math.round(s.x), Math.round(s.z) + sign)
        for (let i = 0; i < amount; i++) {
          const offset = (seconds * (motorway ? 29 : 19) + 2 * s.end * (seed + i / amount)) % (2 * s.end)
          const u = sign * (offset - s.end)
          const grade = Math.atan2(s.at(u + sign) - s.at(u - sign), 2)
          const scale = T.MathUtils.smoothstep(s.end - Math.abs(u), 0, 18)
          place(
            cars,
            s,
            u,
            s.at(u) + 0.14,
            sign * (motorway ? 10.3 : 3.75),
            grade,
            scale,
            scale,
            scale,
            palette[(i + Math.floor(seed * palette.length)) % palette.length],
            sign < 0,
          )
        }
      }
    }
    cars.visible = cars.count > 0
    if (cars.visible) {
      cars.instanceMatrix.needsUpdate = true
      cars.instanceColor!.needsUpdate = true
      cars.computeBoundingSphere()
    }
  }
  // Stamp the deck onto the existing ground shadow texture. The light
  // direction matches the north-west sun used for the surrounding trees.
  function shadows(stamp: (x: number, z: number, radius: number) => void) {
    for (const s of spans) {
      for (let u = -s.end; u <= s.end; u += 5) {
        const h = Math.max(0, s.at(u) - s.ground(u))
        stamp(s.x + u * s.dx + h * 0.92, s.z + u * s.dz + h * 0.77, s.width * 0.72)
      }
    }
  }
  function blocked(x: number, z: number) {
    for (const s of spans) {
      const vx = x - s.x,
        vz = z - s.z
      if (
        Math.abs(vx * s.dz - vz * s.dx) < s.width / 2 + 12 &&
        Math.abs(vx * s.dx + vz * s.dz) < s.end + 10
      )
        return true
    }
    return false
  }
  return { refresh, update, shadows, blocked, motorwayDeck, railwayDeck }
}
