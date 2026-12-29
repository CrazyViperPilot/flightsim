import * as T from 'three'
import { halfDepth, halfWidth } from './germany'

// tools/countryside.py writes two bytes per 10 m cell, NW first. The GPU
// looks up planting angle and tint, the CPU only needs the hedgerow bit.
const size = 512,
  tile = size * 10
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
  for (let i = 0; i < size * size; i++) {
    if (data[i * 2 + 1] & 128) edges.push((i % size) * 10 + 5, tile - 5 - Math.floor(i / size) * 10)
  }
  function hedges(x: number, z: number, plant: PlantHedge) {
    let east = x + halfWidth,
      north = halfDepth - z
    east += 28 * Math.sin(north * 0.0021)
    north += 22 * Math.sin(east * 0.0027)
    const u = 0.96 * east + 0.28 * north,
      v = -0.28 * east + 0.96 * north
    // Each site has at most one copy within the planting radius.
    for (let i = 0; i < edges.length; i += 2) {
      const a = edges[i] + tile * Math.round((u - edges[i]) / tile)
      const b = edges[i + 1] + tile * Math.round((v - edges[i + 1]) / tile)
      if ((a - u) ** 2 + (b - v) ** 2 > 2470 ** 2) continue
      const [px, pz] = plotPosition(a, b)
      if ((px - x) ** 2 + (pz - z) ** 2 < 2350 ** 2) plant(px, pz)
    }
  }
  return { map, hedges }
}
