import * as T from 'three'
import { terrainHeight } from './height'
import { woodland } from './valleyPlan'

// Slope, shelter and woodland of the training area in one RGBA map, baked once
// from `terrainHeight`. The terrain mesh is coarser than this map and keeps its
// heights, only its light and its ground cover follow the finer relief.
// Row 0 is the north edge, one texel covers 36 m. R and G hold the east and
// south part of the normal, B the woodland, A hollows (dark) and crests.
const columns = 640,
  rows = 768,
  step = 36
export const reliefArea = {
  west: (-columns * step) / 2,
  north: -19400,
  width: columns * step,
  depth: rows * step,
} as const
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v)))

export type Relief = ReturnType<typeof bakeRelief>
export function bakeRelief() {
  const heights = new Float32Array(columns * rows)
  for (let j = 0, n = 0; j < rows; j++)
    for (let i = 0; i < columns; i++)
      // The sea floor must not shade the beach.
      heights[n++] = Math.max(
        0,
        terrainHeight(reliefArea.west + (i + 0.5) * step, reliefArea.north + (j + 0.5) * step),
      )
  const data = new Uint8Array(columns * rows * 4)
  const at = (i: number, j: number) =>
    heights[Math.max(0, Math.min(rows - 1, j)) * columns + Math.max(0, Math.min(columns - 1, i))]
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      const h = at(i, j)
      const east = (at(i + 1, j) - at(i - 1, j)) / (2 * step)
      const south = (at(i, j + 1) - at(i, j - 1)) / (2 * step)
      const up = 1 / Math.hypot(east, 1, south)
      const around = (at(i - 3, j) + at(i + 3, j) + at(i, j - 3) + at(i, j + 3)) / 4
      const n = 4 * (j * columns + i)
      data[n] = byte(128 - 127 * east * up)
      data[n + 1] = byte(128 - 127 * south * up)
      data[n + 2] = byte(
        255 *
          woodland(
            reliefArea.west + (i + 0.5) * step,
            reliefArea.north + (j + 0.5) * step,
            h,
            1 - up,
          ),
      )
      data[n + 3] = byte(128 + (h - around) * 1.7)
    }
  function sample(x: number, z: number, channel: number) {
    const u = Math.max(0, Math.min(columns - 1.001, (x - reliefArea.west) / step - 0.5))
    const v = Math.max(0, Math.min(rows - 1.001, (z - reliefArea.north) / step - 0.5))
    const i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j
    const n = 4 * (j * columns + i) + channel,
      s = n + 4 * columns
    return (data[n] * (1 - a) + data[n + 4] * a) * (1 - b) + (data[s] * (1 - a) + data[s + 4] * a) * b
  }
  return {
    data,
    /** 1 - normal.y, 0 on level ground. */
    steep(x: number, z: number) {
      const e = (sample(x, z, 0) - 128) / 127,
        s = (sample(x, z, 1) - 128) / 127
      return 1 - Math.sqrt(Math.max(0, 1 - e * e - s * s))
    },
    /** Share of closed woodland, 0 to 1. Zero outside of the map. */
    wood(x: number, z: number) {
      if (
        x < reliefArea.west ||
        z < reliefArea.north ||
        x > reliefArea.west + reliefArea.width ||
        z > reliefArea.north + reliefArea.depth
      )
        return 0
      return sample(x, z, 2) / 255
    },
    texture() {
      const map = new T.DataTexture(data, columns, rows)
      map.magFilter = T.LinearFilter
      map.minFilter = T.LinearMipmapLinearFilter
      map.generateMipmaps = true
      map.needsUpdate = true
      return map
    },
  }
}

// Seamless structure for all distances, linear RGBA, 512 x 512. Generated once.
// R fine grain, G broad patches, B tree crowns from above, A dipping rock beds.
export function valleyTexture() {
  const n = 512
  let seed = 20270102
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const lattices = new Map<number, Float32Array>()
  for (let k = 4; k <= 256; k *= 2) lattices.set(k, Float32Array.from({ length: k * k }, random))
  const smooth = (v: number) => v * v * (3 - 2 * v)
  function wave(x: number, y: number, k: number) {
    const grid = lattices.get(k)!,
      u = x * k,
      v = y * k,
      i = Math.floor(u),
      j = Math.floor(v),
      a = smooth(u - i),
      b = smooth(v - j),
      m = k - 1
    const top = (j & m) * k,
      low = ((j + 1) & m) * k
    return (
      (grid[top + (i & m)] * (1 - a) + grid[top + ((i + 1) & m)] * a) * (1 - b) +
      (grid[low + (i & m)] * (1 - a) + grid[low + ((i + 1) & m)] * a) * b
    )
  }
  const cells = 56
  const crowns = Float32Array.from({ length: cells * cells * 3 }, random)
  const pixels = new Uint8Array(n * n * 4)
  for (let j = 0, p = 0; j < n; j++)
    for (let i = 0; i < n; i++, p += 4) {
      const x = i / n,
        y = j / n
      const w64 = wave(x, y, 64),
        w128 = wave(x, y, 128),
        w256 = wave(x, y, 256)
      const grain =
        0.16 * wave(x, y, 16) + 0.22 * wave(x, y, 32) + 0.24 * w64 + 0.2 * w128 + 0.18 * w256
      const broad =
        0.42 * wave(x, y, 4) + 0.28 * wave(x, y, 8) + 0.18 * wave(y, x, 16) + 0.12 * wave(y, x, 32)
      // Crowns of different size and brightness with dark gaps between them.
      const cx = x * cells,
        cy = y * cells
      let close = 9,
        light = 0
      for (let b = Math.floor(cy) - 1; b <= Math.floor(cy) + 1; b++)
        for (let a = Math.floor(cx) - 1; a <= Math.floor(cx) + 1; a++) {
          const k = 3 * (((b + cells) % cells) * cells + ((a + cells) % cells))
          const dx = cx - a - crowns[k],
            dy = cy - b - crowns[k + 1]
          const d = (dx * dx + dy * dy) * (0.75 + 0.6 * crowns[k + 2])
          if (d < close) {
            close = d
            light = crowns[k + 2]
          }
        }
      const crown = Math.max(0, 1 - close * 1.5) * (0.62 + 0.38 * light) + 0.24 * (w128 - 0.5)
      // Beds of rock: long along U, broken by ridged cracks.
      const bend = 0.09 * wave(x, y, 4) + 0.03 * wave(x, y, 16)
      let rock = 0
      for (const [k, weight] of [
        [8, 0.3],
        [16, 0.26],
        [32, 0.2],
        [64, 0.14],
        [128, 0.1],
      ])
        rock += weight * (1 - Math.abs(2 * wave(x + bend, y + bend * 0.7, k) - 1))
      pixels[p] = byte(255 * (0.5 + 1.55 * (grain - 0.5)))
      pixels[p + 1] = byte(255 * (0.5 + 1.6 * (broad - 0.5)))
      pixels[p + 2] = byte(255 * crown)
      pixels[p + 3] = byte(255 * (0.5 + 1.9 * (rock - 0.5) + 0.25 * (w256 - 0.5)))
    }
  const map = new T.DataTexture(pixels, n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}
