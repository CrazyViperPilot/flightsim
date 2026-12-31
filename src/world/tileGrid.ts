import * as T from 'three'
import { detailSpacing, elevation, halfDepth, halfWidth, nearHighlands, spacing } from './germany'
import { terrainLightSteps } from './terrainLight'

export const innerRadius = 12000
const span = 72000
const flat = span / spacing
// Use 125 m spacing within 12 km of the tile centre, then return to
// 500 m out to the 36 km horizon. One connected grid avoids cracks.
const inner = innerRadius / detailSpacing
const refined = 2 * (inner + 24000 / spacing)

// Same result as computeVertexNormals for a plane grid, in slices.
export function* gridNormals(geometry: T.PlaneGeometry): Generator<void> {
  const p = geometry.attributes.position.array as Float32Array
  const n = geometry.attributes.normal.array as Float32Array
  const index = geometry.index!.array
  n.fill(0)
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3,
      b = index[i + 1] * 3,
      c = index[i + 2] * 3
    const ux = p[c] - p[b],
      uy = p[c + 1] - p[b + 1],
      uz = p[c + 2] - p[b + 2]
    const vx = p[a] - p[b],
      vy = p[a + 1] - p[b + 1],
      vz = p[a + 2] - p[b + 2]
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx
    for (const k of [a, b, c]) {
      n[k] += x
      n[k + 1] += y
      n[k + 2] += z
    }
    if (i % 24576 === 24573) yield
  }
  for (let i = 0; i < n.length; i += 3) {
    const length = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1
    n[i] /= length
    n[i + 1] /= length
    n[i + 2] /= length
  }
  geometry.attributes.normal.needsUpdate = true
}

// Triangles in the order of PlaneGeometry, which fills plain arrays and takes
// ten times as long for the fine grid.
export function gridIndex(n: number) {
  const index = new Uint32Array(n * n * 6)
  for (let j = 0, i = 0; j < n; j++)
    for (let k = 0; k < n; k++) {
      const a = j * (n + 1) + k,
        b = a + n + 1
      index[i++] = a
      index[i++] = b
      index[i++] = a + 1
      index[i++] = b
      index[i++] = b + 1
      index[i++] = a + 1
    }
  return new T.BufferAttribute(index, 1)
}
function plane(n: number, index: T.BufferAttribute) {
  const geometry = new T.PlaneGeometry(span, span, 1, 1)
  Object.assign(geometry.parameters, { widthSegments: n, heightSegments: n })
  const count = (n + 1) ** 2
  geometry.setIndex(index)
  for (const [name, size] of [
    ['position', 3],
    ['normal', 3],
    ['uv', 2],
  ] as const)
    geometry.setAttribute(name, new T.BufferAttribute(new Float32Array(count * size), size))
  return geometry
}

// Two grids per resolution. One is on screen, the other takes the next tile.
export function tileGrids(heights: Uint16Array) {
  const pair = (n: number) => {
    const index = gridIndex(n)
    return [plane(n, index), plane(n, index)]
  }
  const coarse = pair(flat)
  let fine: T.PlaneGeometry[] | undefined
  return {
    initial: coarse[0],
    /** Heights, light and normals around a tile centre in world metres. */
    *build(cx: number, cz: number, shown: T.BufferGeometry): Generator<void, Tile> {
      const detailed = nearHighlands(cx, cz)
      if (detailed && !fine) {
        fine = pair(refined)
        yield
      }
      const geometry = (detailed ? fine! : coarse).find((g) => g !== shown)!
      const n = detailed ? refined : flat
      const p = geometry.attributes.position,
        uv = geometry.attributes.uv
      const axis = (index: number) => {
        const d = index - n / 2
        if (!detailed) return d * spacing
        return Math.abs(d) <= inner
          ? d * detailSpacing
          : Math.sign(d) * (innerRadius + (Math.abs(d) - inner) * spacing)
      }
      for (let j = 0, i = 0; j <= n; j++) {
        const dz = axis(j),
          wz = cz + dz
        for (let k = 0; k <= n; k++, i++) {
          const dx = axis(k),
            wx = cx + dx
          p.setXYZ(i, dx, elevation(heights, wx, wz), dz)
          uv.setXY(i, 0.5 + wx / (halfWidth * 2), 0.5 - wz / (halfDepth * 2))
        }
        if (j % 32 === 31) yield
      }
      p.needsUpdate = uv.needsUpdate = true
      yield* terrainLightSteps(geometry)
      yield
      yield* gridNormals(geometry)
      yield
      geometry.computeBoundingSphere()
      return { geometry, detailed }
    },
  }
}
export type Tile = { geometry: T.PlaneGeometry; detailed: boolean }
