import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { bridge, rise, slope } from './bridgeLayout'

/** A compact, merged vertex-colour model of the red steel river bridge. */
export function createBridge(): THREE.Mesh {
  const parts: THREE.BufferGeometry[] = []
  const palette = {
    deck: 0x44494a,
    asphalt: 0x343a3b,
    marking: 0xe7e2c9,
    centerline: 0xd9b94e,
    red: 0xb83228,
    redLight: 0xd34a36,
    redDark: 0x78251f,
    concrete: 0x77766f,
    metal: 0x343839,
  }
  const color = new THREE.Color()

  function add(geometry: THREE.BufferGeometry, hex: number) {
    const colors = new Float32Array(geometry.attributes.position.count * 3)
    color.setHex(hex)
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i)
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    parts.push(geometry)
  }
  function box(
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    hex: number,
    rz = 0,
  ) {
    const g = new THREE.BoxGeometry(sx, sy, sz)
    g.rotateZ(rz)
    g.translate(bridge.x + x, y, bridge.z + z)
    add(g, hex)
  }
  function beam(
    a: [number, number, number],
    b: [number, number, number],
    radius: number,
    hex: number,
    radial = 6,
  ) {
    const start = new THREE.Vector3(bridge.x + a[0], a[1], bridge.z + a[2])
    const end = new THREE.Vector3(bridge.x + b[0], b[1], bridge.z + b[2])
    const delta = end.clone().sub(start)
    const g = new THREE.CylinderGeometry(radius, radius, delta.length(), radial, 1, false)
    g.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()),
    )
    g.translate((start.x + end.x) / 2, (start.y + end.y) / 2, (start.z + end.z) / 2)
    add(g, hex)
  }

  const deckTop = bridge.deckY
  box(
    0,
    deckTop - bridge.deckThickness / 2,
    0,
    bridge.halfLength * 2,
    bridge.deckThickness,
    bridge.halfWidth * 2,
    palette.deck,
  )
  // Slightly raised asphalt gives the deck a clear roadway silhouette.
  box(0, deckTop + 0.065, 0, bridge.halfLength * 2 - 1, 0.13, 13.5, palette.asphalt)

  // Paired Warren trusses. The small panel spacing keeps the silhouette legible
  // from above, below, and either bank while staying within the triangle budget.
  const low = deckTop + 1.15
  const high = bridge.top
  const half = bridge.trussHalf
  const panels = 12
  for (const side of [-1, 1]) {
    const z = side * 7.25
    beam([-half, low, z], [half, low, z], 0.72, palette.redDark, 8)
    beam([-half, high, z], [half, high, z], 0.78, palette.red, 8)
    for (let i = 0; i <= panels; i++) {
      const x = -half + (2 * half * i) / panels
      beam([x, low, z], [x, high, z], 0.43, palette.redLight, 6)
      if (i < panels) {
        const nextX = -half + (2 * half * (i + 1)) / panels
        const diagColor = i % 2 ? palette.redDark : palette.red
        beam([x, low, z], [nextX, high, z], 0.48, diagColor, 6)
        beam([x, high, z], [nextX, low, z], 0.48, diagColor, 6)
      }
    }
    // Narrow handrails and regular posts sit just outside the roadway edge.
    beam(
      [-half, deckTop + 4.3, side * 7.85],
      [half, deckTop + 4.3, side * 7.85],
      0.15,
      palette.redLight,
      5,
    )
    for (let i = 0; i <= 24; i++) {
      const x = -half + (2 * half * i) / 24
      beam([x, deckTop + 0.5, side * 7.85], [x, deckTop + 4.3, side * 7.85], 0.12, palette.red, 5)
    }
  }
  // Cross frames and underside stringers prevent the trusses reading as flat walls.
  for (let i = 0; i <= panels; i++) {
    const x = -half + (2 * half * i) / panels
    beam([x, deckTop - 1, -7.25], [x, deckTop - 1, 7.25], 0.42, palette.redDark, 6)
    if (i % 2 === 0) beam([x, high, -7.25], [x, high, 7.25], 0.42, palette.red, 6)
  }
  for (const z of [-5.6, 5.6])
    beam(
      [-bridge.halfLength, deckTop - 1.3, z],
      [bridge.halfLength, deckTop - 1.3, z],
      0.34,
      palette.metal,
      6,
    )

  // Concrete river piers and the two sloped approach slabs.
  for (const side of [-1, 1]) {
    for (let i = 1; i <= 2; i++) {
      const x = side * i * bridge.pierSpacing
      box(x, deckTop - 4.5, 0, 4, 9, 13.2, palette.concrete)
      box(x, deckTop - 2.96, 0, 5, 0.24, 14.2, 0x89877e)
    }
    const mid = side * (bridge.halfLength + bridge.rampLength / 2)
    const length = Math.hypot(bridge.rampLength, rise)
    box(mid, deckTop - rise / 2 - 1, 0, length, 2, 16, palette.deck, -slope * side)
    box(mid, deckTop - rise / 2 + 0.065, 0, length, 0.13, 13.5, palette.asphalt, -slope * side)
    for (const edge of [-1, 1]) {
      box(
        (side * (half + bridge.halfLength)) / 2,
        deckTop + 0.6,
        edge * 7.4,
        bridge.halfLength - half,
        1.2,
        0.55,
        palette.concrete,
      )
      box(mid, deckTop - rise / 2 + 0.6, edge * 7.4, length, 1.2, 0.55, palette.concrete, -slope * side)
      box(
        mid,
        deckTop - rise / 2 + 0.16,
        edge * 6.25,
        length,
        0.05,
        0.15,
        palette.marking,
        -slope * side,
      )
    }
  }

  for (let x = -bridge.halfLength + 5; x < bridge.halfLength - 5; x += 13) {
    box(x, deckTop + 0.16, 0, 6.5, 0.05, 0.18, palette.centerline)
  }
  for (const z of [-6.25, 6.25])
    box(0, deckTop + 0.15, z, bridge.halfLength * 2 - 5, 0.045, 0.13, palette.marking)
  // Small expansion joints and rivet plates add scale cues without clutter.
  for (const x of [-half, -half / 2, 0, half / 2, half]) {
    box(x, deckTop + 0.145, 0, 0.22, 0.05, 13.2, 0x596062)
    for (const side of [-1, 1]) box(x, low - 0.08, side * 7.75, 1.8, 0.5, 0.32, palette.redDark)
  }

  const merged = mergeGeometries(parts, false)
  if (!merged) throw new Error('Could not merge bridge geometry')
  for (const part of parts) part.dispose()
  const mesh = new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ vertexColors: true }))
  mesh.name = 'red-steel-truss-bridge'
  mesh.userData.triangleCount = merged.index
    ? merged.index.count / 3
    : merged.attributes.position.count / 3
  return mesh
}
