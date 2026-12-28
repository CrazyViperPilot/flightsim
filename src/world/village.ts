import * as T from 'three'
import type { Day } from '../missions'
import { hash, terrainHeight } from './height'

// Two facade patterns, one slate roof and a neutral patch in a 2x2 atlas.
// The emissive mask lights individual panes, leaving shutters and mullions dark.
function facades() {
  const size = 256
  const diffuse = new Uint8Array(size * size * 4),
    lights = new Uint8Array(diffuse.length)
  function rect(x: number, y: number, w: number, h: number, ink: number, lit = false) {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) {
        const n = (j * size + i) * 4
        diffuse[n] = ink >> 16
        diffuse[n + 1] = ink >> 8
        diffuse[n + 2] = ink
        diffuse[n + 3] = lights[n + 3] = 255
        if (lit) lights[n] = lights[n + 1] = lights[n + 2] = 255
      }
  }
  rect(0, 0, 256, 256, 0xffffff)
  for (const x of [0, 128]) {
    rect(x, 0, 128, 25, 0x848582)
    rect(x, 25, 128, 2, 0x686967)
    rect(x, 116, 128, 12, 0xbdb9ae)
    for (let row = 0; row < 2; row++)
      for (let col = 0; col < 3; col++) {
        const a = x + 18 + col * 38,
          b = 34 + row * 44
        if (row === 0 && col === 1) {
          rect(a - 3, 23, 23, 35, 0x6a5548)
          rect(a, 23, 17, 32, 0x372d29)
          rect(a + 3, 41, 11, 11, 0x7d8c91)
          rect(a - 5, 20, 27, 3, 0x464849)
          continue
        }
        rect(a - 5, b - 3, 27, 27, 0xd3cfc5)
        rect(a - 3, b, 23, 23, 0xffffff)
        rect(a - 8, b, 6, 23, 0x415764)
        rect(a + 19, b, 6, 23, 0x415764)
        rect(a - 4, b - 2, 25, 3, 0x625f5a)
        for (const dx of [0, 10])
          for (const dy of [1, 12])
            rect(a + dx, b + dy, 8, 9, 0x364755, hash(col + row * 3, x + 41) > 0.63)
      }
  }
  for (let i = 0; i < 128; i++)
    for (let j = 128; j < 256; j++) {
      const v = Math.floor(193 + hash(i, j) * 47 + (j % 8 === 0 ? -47 : 0) + (i % 6 === 0 ? -13 : 0))
      rect(i, j, 1, 1, v * 0x010101)
    }
  function texture(bytes: Uint8Array) {
    const map = new T.DataTexture(bytes, size, size)
    map.colorSpace = T.SRGBColorSpace
    map.generateMipmaps = true
    map.minFilter = T.LinearMipmapLinearFilter
    map.magFilter = T.LinearFilter
    map.needsUpdate = true
    return map
  }
  return { map: texture(diffuse), emissiveMap: texture(lights) }
}

export function lots() {
  const houses = []
  for (let block = 0; block < 10; block++)
    for (let k = 0; k < 6; k++)
      for (let lane = 0; lane < 6; lane++) {
        const i = block * 36 + k * 6 + lane
        if (hash(i, 33) < 0.28) continue
        const x = -552 + 70 * Math.floor(lane / 2) + (lane % 2 ? 1 : -1) * (15 + hash(i, 8) * 6)
        const z = -876 + block * 222 + k * 34 + hash(i, 6) * 8
        if (Math.abs(z - 690) < 17) continue
        houses.push({
          i,
          x,
          z,
          w: 11 + hash(i, 12) * 8,
          d: 13 + hash(i, 23) * 10,
          h: 7 + hash(i, 73) * 3,
        })
      }
  return houses
}

// World metres, ridge along Z. All houses share one indexed mesh, including
// the warm windows, so the village has the same draw cost at night.
export function createVillage() {
  const positions: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const color = new T.Color()
  type Pt = [number, number, number]
  function face(a: Pt, b: Pt, c: Pt, d: Pt | null, ink: number, tile = 3) {
    const n = positions.length / 3
    color.setHex(ink)
    const u = (tile % 2) * 0.5 + 0.009,
      v = Math.floor(tile / 2) * 0.5 + 0.009
    positions.push(...a, ...b, ...c)
    uv.push(u, v, u + 0.482, v, u + 0.482, v + 0.482)
    indices.push(n, n + 1, n + 2)
    if (d) {
      positions.push(...d)
      uv.push(u, v + 0.482)
      indices.push(n, n + 2, n + 3)
    }
    for (let j = 0; j < (d ? 4 : 3); j++) colors.push(color.r, color.g, color.b)
  }
  function walls(
    x: number,
    z: number,
    w: number,
    d: number,
    base: number,
    top: number,
    ink: number,
    tile: number,
  ) {
    const a = x - w / 2,
      b = x + w / 2,
      s = z + d / 2,
      n = z - d / 2
    face([a, base, s], [b, base, s], [b, top, s], [a, top, s], ink, tile)
    face([b, base, n], [a, base, n], [a, top, n], [b, top, n], ink, tile)
    face([b, base, s], [b, base, n], [b, top, n], [b, top, s], ink, tile)
    face([a, base, n], [a, base, s], [a, top, s], [a, top, n], ink, tile)
  }
  const plaster = [0xe4c895, 0xd9ded8, 0xf2e5cb, 0xe4af95, 0xd9d3ba]
  const roofs = [0x9a4934, 0x65595b, 0x963c28, 0x495258, 0xbc6c50]
  for (const { i, x, z, w, d, h } of lots()) {
    const top = terrainHeight(x, z) + h,
      ridge = top + 3.5 + hash(i, 74) * 1.6
    const wall = plaster[Math.floor(hash(i, 4) * plaster.length)]
    walls(x, z, w, d, top - h - 1.6, top, wall, i % 2)
    const north = z - d / 2,
      south = z + d / 2
    face([x - w / 2, top, south], [x + w / 2, top, south], [x, ridge, south], null, wall)
    face([x + w / 2, top, north], [x - w / 2, top, north], [x, ridge, north], null, wall)
    const roof = roofs[Math.floor(hash(i, 5) * roofs.length)]
    const n = north - 0.65,
      s = south + 0.65
    for (const dir of [-1, 1]) {
      const e = x + dir * (w / 2 + 0.72),
        y = top - ((ridge - top) * 1.44) / w
      const a = dir > 0 ? s : n,
        b = dir > 0 ? n : s
      face([e, y, a], [e, y, b], [x, ridge, b], [x, ridge, a], roof, 2)
    }
    const cx = x + w * 0.21,
      cz = z - d * 0.23
    walls(cx, cz, 1.3, 1.3, top, ridge + 0.8, 0x937360, 3)
    face(
      [cx - 0.65, ridge + 0.8, cz + 0.65],
      [cx + 0.65, ridge + 0.8, cz + 0.65],
      [cx + 0.65, ridge + 0.8, cz - 0.65],
      [cx - 0.65, ridge + 0.8, cz - 0.65],
      0x383335,
    )
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    ...facades(),
    emissive: 0xffae51,
    emissiveIntensity: 0,
  })
  const root = new T.Mesh(geo, material)
  return {
    root,
    setDay(mode: Day) {
      material.emissiveIntensity = mode === 'night' ? 1.9 : mode === 'sunset' ? 0.63 : 0
    },
  }
}
