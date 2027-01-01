import * as T from 'three'
import { terrainHeight, noise, hash } from './height'
import type { Quality } from '../contracts'

export function trainingTerrain(q: Quality, material: T.Material) {
  return patches(ground(q === 'Performance' ? 208 : q === 'Balanced' ? 288 : 416), material)
}

function ground(res: number) {
  // Compress the central mesh interval to give the runway and valley finer detail.
  const geo = new T.PlaneGeometry(1, 1, res, res)
  geo.rotateX(-Math.PI / 2)
  const p = geo.attributes.position,
    uv = geo.attributes.uv
  const color = new Float32Array(p.count * 3)
  const stretch = (v: number) => v * 2 * (11200 + 20800 * Math.pow(2 * Math.abs(v), 3))
  for (let i = 0; i < p.count; i++) {
    const x = stretch(p.getX(i)),
      z = stretch(p.getZ(i)),
      h = terrainHeight(x, z)
    p.setXYZ(i, x, h, z)
    uv.setXY(i, x / 860, z / 860)
  }
  geo.computeVertexNormals()
  const c = new T.Color(),
    meadow = new T.Color(0x91a157),
    fir = new T.Color(0x26493b),
    stone = new T.Color(0x827d70),
    snow = new T.Color(0xeeeef1),
    sand = new T.Color(0xb9a67c)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      h = p.getY(i),
      ny = geo.attributes.normal.getY(i)
    const f = noise(x / 420, z / 420),
      blend = T.MathUtils.clamp
    c.copy(fir)
      .lerp(meadow, f * 0.76)
      .lerp(stone, blend((0.86 - ny) * 4 + h / 1600 - 0.27, 0, 1))
    c.lerp(snow, blend((h - 1670 + f * 370) / 310, 0, 1) * blend((ny - 0.28) * 2, 0, 1))
    if (h < 10) c.lerp(sand, blend(1 - h / 10, 0, 1))
    // Multiscale ridges break up broad areas of bare rock without extra meshes.
    const fault = noise((x + z * 0.37) / 153, (z - x * 0.37) / 405)
    c.multiplyScalar(0.77 + 0.21 * fault + 0.15 * hash(i, 7))
    c.toArray(color, i * 3)
  }
  geo.setAttribute('color', new T.BufferAttribute(color, 3))
  return geo
}

function fan(out: number[], center: number, rim: number[]) {
  rim.forEach((v, k) => out.push(center, v, rim[(k + 1) % rim.length]))
}

// Vertex coordinates are shared between levels. Only the index buffers change.
// Each 2x2 block can keep individual edge samples and fan them to its centre.
function tileGeometry(grid: T.PlaneGeometry, start: number, side: number, origin: T.Vector3) {
  const stride = grid.parameters.widthSegments + 1
  const p = grid.attributes.position
  const w = side + 1
  const vertices: number[] = []
  for (let j = 0; j <= side; j++) for (let i = 0; i <= side; i++) vertices.push(start + j * stride + i)

  // Midpoints on a shared edge must use the same height even across tile origins.
  const extra = new Map<number, [number, number, number]>()
  function midpoint(a: number, b: number) {
    const key = a * vertices.length + b
    if (!extra.has(key)) extra.set(key, [vertices.length + extra.size, vertices[a], vertices[b]])
    return extra.get(key)![0]
  }
  // Double the sampling density only around the winding valley. Include
  // touching blocks in both levels so that no half edge meets a whole one.
  const halfWidth = 700,
    north = -14000,
    south = -2500
  const inValley = (n: number) =>
    Math.abs(p.getX(n)) <= halfWidth && p.getZ(n) >= north && p.getZ(n) <= south
  function touchesValley(a: number) {
    const nw = vertices[a],
      se = vertices[a + 2 * w + 2]
    return (
      p.getX(nw) <= halfWidth && p.getX(se) >= -halfWidth && p.getZ(nw) <= south && p.getZ(se) >= north
    )
  }

  function fineCell(out: number[], a: number) {
    const b = a + w,
      d = a + 1,
      e = b + 1
    const nw = inValley(vertices[a]),
      ne = inValley(vertices[d]),
      sw = inValley(vertices[b]),
      se = inValley(vertices[e])
    const left = nw && sw,
      right = ne && se,
      top = nw && ne,
      bottom = sw && se
    if (!left && !right && !top && !bottom) {
      out.push(a, b, d, b, e, d)
      return
    }
    const center = midpoint(a, e)
    const rim = [
      a,
      ...(left ? [midpoint(a, b)] : []),
      b,
      ...(bottom ? [midpoint(b, e)] : []),
      e,
      ...(right ? [midpoint(d, e)] : []),
      d,
      ...(top ? [midpoint(a, d)] : []),
    ]
    fan(out, center, rim)
  }
  // Retain narrow ridges whose peaks would disappear in the distance.
  function keep(a: number, b: number) {
    const m = vertices[(a + b) / 2]
    return Math.abs(p.getY(m) - (p.getY(vertices[a]) + p.getY(vertices[b])) / 2) > 220
  }
  const near: number[] = [],
    far: number[] = []
  for (let j = 0; j < side; j += 2)
    for (let i = 0; i < side; i += 2) {
      const a = j * w + i,
        b = a + 2 * w,
        d = a + 2,
        e = b + 2,
        center = a + w + 1
      const first = near.length
      fineCell(near, a)
      fineCell(near, a + 1)
      fineCell(near, a + w)
      fineCell(near, center)
      if (touchesValley(a)) {
        for (let k = first; k < near.length; k++) far.push(near[k])
        continue
      }
      const left = i === 0 || touchesValley(a - 2) || keep(a, b),
        right = i === side - 2 || touchesValley(d) || keep(d, e)
      const top = j === 0 || touchesValley(a - 2 * w) || keep(a, d),
        bottom = j === side - 2 || touchesValley(b) || keep(b, e)
      if (left || right || top || bottom || keep(b, d)) {
        const rim = [
          a,
          ...(left ? [a + w] : []),
          b,
          ...(bottom ? [b + 1] : []),
          e,
          ...(right ? [d + w] : []),
          d,
          ...(top ? [a + 1] : []),
        ]
        fan(far, center, rim)
      } else far.push(a, b, d, b, e, d)
    }

  const close = new T.BufferGeometry(),
    distant = new T.BufferGeometry()
  for (const [key, attr] of Object.entries(grid.attributes)) {
    const values = new Float32Array((vertices.length + extra.size) * attr.itemSize)
    const position = key === 'position'
    vertices.forEach((n, i) => {
      const k = i * attr.itemSize
      values[k] = attr.getX(n) - (position ? origin.x : 0)
      values[k + 1] = attr.getY(n)
      if (attr.itemSize === 3) values[k + 2] = attr.getZ(n) - (position ? origin.z : 0)
    })
    for (const [i, a, b] of extra.values()) {
      const k = i * attr.itemSize
      const x = (attr.getX(a) + attr.getX(b)) / 2
      const z = attr.itemSize === 3 ? (attr.getZ(a) + attr.getZ(b)) / 2 : 0
      values[k] = x - (position ? origin.x : 0)
      values[k + 1] = position ? terrainHeight(x, z) : (attr.getY(a) + attr.getY(b)) / 2
      if (attr.itemSize === 3) values[k + 2] = z - (position ? origin.z : 0)
    }
    const attribute = new T.BufferAttribute(values, attr.itemSize)
    close.setAttribute(key, attribute)
    distant.setAttribute(key, attribute)
  }
  close.setIndex(near)
  distant.setIndex(far)
  close.computeBoundingSphere()
  distant.boundingSphere = close.boundingSphere
  return { close, distant }
}

// A common boundary at full resolution prevents gaps when a neighbouring patch switches LOD.
function patches(grid: T.PlaneGeometry, material: T.Material) {
  const tiles: T.LOD[] = []
  const size = grid.parameters.widthSegments,
    side = size / 4,
    stride = size + 1
  const p = grid.attributes.position
  for (let r = 0; r < size; r += side)
    for (let c = 0; c < size; c += side) {
      const lod = new T.LOD()
      const origin = new T.Vector3(
        (p.getX(c) + p.getX(c + side)) * 0.5,
        0,
        (p.getZ(r * stride) + p.getZ((r + side) * stride)) * 0.5,
      )
      lod.position.copy(origin)
      const { close, distant } = tileGeometry(grid, r * stride + c, side, origin)
      lod.addLevel(new T.Mesh(close, material), 0, 0.1)
      lod.addLevel(new T.Mesh(distant, material), 18000, 0.1)
      tiles.push(lod)
    }
  grid.dispose()
  return tiles
}
