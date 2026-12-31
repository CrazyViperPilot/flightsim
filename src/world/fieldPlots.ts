import * as T from 'three'
import { hash } from './height'
import { halfDepth, halfWidth } from './germany'

// tools/countryside.py writes two bytes per 10 m cell, NW first. The GPU
// looks up planting angle and tint, the CPU also reads the hedgerow bit.
const size = 512,
  tile = size * 10
export type BaleSite = (x: number, z: number, yaw: number) => void
export type PlantHedge = (x: number, z: number) => void

// Invert the rotation and the two shears in countryside.glsl. Working in
// metres makes repeated plots line up with the field borders at any origin.
export function plotPosition(u: number, v: number) {
  let east = 0.96 * u - 0.28 * v
  let north = 0.28 * u + 0.96 * v
  north -= 22 * Math.sin(east * 0.0027)
  east -= 28 * Math.sin(north * 0.0021)
  return [east - halfWidth, halfDepth - north]
}

export function fieldPlots(data: Uint8Array) {
  if (data.length !== size * size * 2) throw Error('Deutschland · Ungültige Felddaten')
  const map = new T.DataTexture(data, size, size, T.RGFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = map.minFilter = T.NearestFilter
  map.flipY = true
  map.needsUpdate = true
  const edges: number[] = []
  const stubble: number[] = []
  for (let i = 0; i < size * size; i++) {
    if (data[i * 2 + 1] & 128) edges.push((i % size) * 10 + 5, tile - 5 - Math.floor(i / size) * 10)
    // Keep a full cell clear of parcel boundaries, including wrap seams.
    const tint = data[i * 2 + 1]
    if (tint < 114 || tint >= 128) continue
    const u = i % size,
      v = Math.floor(i / size)
    let interior = true
    for (let j = v - 1; j <= v + 1; j++)
      for (let k = u - 1; k <= u + 1; k++) {
        const cell = ((j & 511) * size + (k & 511)) * 2
        if (data[cell + 1] !== tint || data[cell] !== data[2 * i]) interior = false
      }
    if (interior)
      stubble.push(u * 10 + 5, tile - 5 - v * 10, (data[2 * i] * 2.7) / 255 - 1.35, tint / 127)
  }
  function centre(x: number, z: number) {
    let east = x + halfWidth,
      north = halfDepth - z
    east += 28 * Math.sin(north * 0.0021)
    north += 22 * Math.sin(east * 0.0027)
    const u = 0.96 * east + 0.28 * north,
      v = -0.28 * east + 0.96 * north
    return [u, v]
  }
  function hedges(x: number, z: number, plant: PlantHedge) {
    const [u, v] = centre(x, z)
    // Each site has at most one copy within the planting radius.
    for (let i = 0; i < edges.length; i += 2) {
      const a = edges[i] + tile * Math.round((u - edges[i]) / tile)
      const b = edges[i + 1] + tile * Math.round((v - edges[i + 1]) / tile)
      if ((a - u) ** 2 + (b - v) ** 2 > 2470 ** 2) continue
      const [px, pz] = plotPosition(a, b)
      if ((px - x) ** 2 + (pz - z) ** 2 < 2350 ** 2) plant(px, pz)
    }
  }
  // Place bales on every other windrow. Snap in the global planting
  // frame so re-centring either terrain grid cannot slide them along a row.
  function bales(x: number, z: number, plant: BaleSite) {
    const [u, v] = centre(x, z)
    const spacing = (4 * Math.PI) / 0.49
    for (let i = 0; i < stubble.length; i += 4) {
      const a = stubble[i] + tile * Math.round((u - stubble[i]) / tile)
      const b = stubble[i + 1] + tile * Math.round((v - stubble[i + 1]) / tile)
      if ((a - u) ** 2 + (b - v) ** 2 > 1550 ** 2) continue
      const angle = stubble[i + 2],
        seed = stubble[i + 3]
      const c = Math.cos(angle),
        s = Math.sin(angle)
      const line = Math.round((a * c + b * s + seed * 52) / spacing)
      const across = line * spacing - seed * 52
      const shift = hash(line, seed * 127) * 37
      const along = Math.round((b * c - a * s - shift) / 37) * 37 + shift
      const east = across * c - along * s,
        north = across * s + along * c
      // Only the cell containing the snapped point may emit it.
      if (east < a - 5 || east >= a + 5 || north < b - 5 || north >= b + 5) continue
      const [px, pz] = plotPosition(east, north)
      if ((px - x) ** 2 + (pz - z) ** 2 > 1450 ** 2) continue
      const [ex, ez] = plotPosition(east + c, north + s)
      plant(px, pz, Math.atan2(pz - ez, ex - px))
    }
  }
  return { map, hedges, bales }
}
