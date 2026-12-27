import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { hash, noise, riverAxis, terrainHeight } from './height'
import { surface } from '../cockpit/displays'

// One RGBA overlay for the valley, in terrain metres. Alpha blends field edges
// into the base rock/grass material, so there is no coplanar overlay geometry.
export function valleyMap() {
  const { g, tex } = surface(512, 4096)
  tex.flipY = false
  const sx = 512 / 2048,
    sz = 4096 / 21504
  g.setTransform(sx, 0, 0, -sz, 256, sz * 7680)
  const fields = [
    '#7b894a',
    '#92944f',
    '#99945a',
    '#ae9853',
    '#758145',
    '#917440',
    '#506d42',
    '#858849',
    '#476346',
  ]
  for (let j = 0; j < 125; j++) {
    const z = -13780 + j * 172
    const river = z < -2100
    const axis = river ? riverAxis(z) : 0
    for (let i = -5; i < 5; i++) {
      const x = axis + i * 155 + 48 * noise(i, j * 0.42)
      const w = 148 + 40 * noise(i + 1, j * 0.42) - 40 * noise(i, j * 0.42)
      if (Math.abs(x) > 950 || hash(i, j) < 0.16) continue
      if (!river && z < 1600 && z > -2000 && x < 360 && x + w > -320) continue
      const h = terrainHeight(x + w * 0.5, z + 80)
      if (h > 44) continue
      const seed = hash(i + 209, j)
      g.save()
      g.translate(x, z)
      g.transform(1, 0.06 * Math.sin(j / 9), 0.043 * Math.sin(i), 1, 0, 0)
      g.globalAlpha = 0.5 + seed * 0.24
      g.fillStyle = fields[Math.floor(seed * fields.length)]
      g.fillRect(0, 0, w, 168)
      g.fillStyle = '#192e1a'
      g.globalAlpha = 0.37
      g.fillRect(0, 1, w, 4)
      g.fillRect(0, 2, 4, 162)
      g.globalAlpha = 0.11
      for (let k = 9; k < 160; k += 10) {
        if (seed > 0.5) g.fillRect(0, k, w, 4)
        else if (k < w - 5) g.fillRect(k, 0, 4, 168)
      }
      g.restore()
    }
  }
  // The village access roads connect to the tower. The houses are generated
  // from the same block dimensions below. Keep the approach clear of buildings.
  g.fillStyle = '#65625b'
  for (const x of [-552, -482, -412]) g.fillRect(x - 5, -912, 10, 2240)
  for (let i = 0; i < 11; i++) g.fillRect(-573, -904 + i * 222, 186, 8)
  g.fillRect(-412, 684, 315, 10)
  g.fillRect(-114, 690, 8, 710)
  g.fillRect(-412, 1394, 302, 9)
  g.fillRect(309, 328, 9, 1040)
  g.fillRect(309, 327, 68, 10)
  g.fillRect(370, -1560, 9, 1900)
  g.fillRect(-393, -1562, 772, 9)
  g.fillRect(-393, -1557, 9, 658)
  // Cut grass strips and the pale gravel edge of the runway.
  for (let i = 0; i < 20; i++) {
    g.fillStyle = i % 2 ? '#cebb6d30' : '#34513236'
    g.fillRect(-101 + i * 10, -1510, 10, 3020)
  }
  g.fillStyle = '#8c8568bb'
  g.fillRect(-36, -1508, 72, 3016)
  g.fillStyle = '#45423a'
  g.fillRect(-637, -5507, 461, 14)
  g.resetTransform()
  for (let row = 0; row < 4096; row++) {
    const z = 7680 - (row + 0.5) / sz
    if (z > -2100) continue
    const x = (riverAxis(z) + 1024) * sx
    const w = (34 * (1 + 0.3 * Math.sin(z * 0.005)) + 6 * (noise(z * 0.019, 4) - 0.5)) * sx
    const grad = g.createLinearGradient(x - w * 1.35, 0, x + w * 1.35, 0)
    for (const [t, color] of [
      [0, '#2d4d3700'],
      [0.065, '#334d32'],
      [0.12, '#b3a574'],
      [0.16, '#548887'],
      [0.44, '#1b4e61'],
      [0.78, '#387577'],
      [0.85, '#a69b71'],
      [0.92, '#37563b'],
      [1, '#33583500'],
    ] as const)
      grad.addColorStop(t, color)
    g.fillStyle = grad
    g.fillRect(x - w * 1.35, row, w * 2.7, 1)
    g.fillStyle = '#585854'
    g.fillRect(x + 39, row, 3, 1)
  }
  return tex
}

export function villages(root: T.Group) {
  const parts: T.BufferGeometry[] = []
  const color = new T.Color()
  function add(geo: T.BufferGeometry, ink: number, x: number, y: number, z: number) {
    const rgb = new Float32Array(geo.attributes.position.count * 3)
    color.setHex(ink)
    for (let j = 0; j < rgb.length; j += 3) color.toArray(rgb, j)
    geo.setAttribute('color', new T.BufferAttribute(rgb, 3))
    geo.translate(x, y, z)
    parts.push(geo)
  }
  for (let block = 0; block < 10; block++) {
    for (let k = 0; k < 6; k++)
      for (let lane = 0; lane < 6; lane++) {
        const i = block * 36 + k * 6 + lane
        if (hash(i, 33) < 0.28) continue
        const x = -552 + 70 * Math.floor(lane / 2) + (lane % 2 ? 1 : -1) * (15 + hash(i, 8) * 6)
        const z = -876 + block * 222 + k * 34 + hash(i, 6) * 8
        if (Math.abs(z - 690) < 17) continue
        const w = 11 + hash(i, 12) * 8,
          d = 13 + hash(i, 23) * 10
        const y = terrainHeight(x, z) + 5 + hash(i, 73) * 7
        add(new T.BoxGeometry(w, 18, d), [0xad9d87, 0x9ca6a2, 0xdacfb7, 0xbca987][i % 4], x, y - 9, z)
        const roof = new T.CylinderGeometry(1, 1, d + 1.6, 3, 1, false)
        roof.rotateX(-Math.PI / 2)
        roof.scale((w + 1.6) / Math.sqrt(3), 3.7, 1)
        add(roof, [0x734939, 0x635655, 0x834934, 0x424e56, 0x965840][i % 5], x, y + 1.8, z)
      }
  }
  // Low steel truss bridge across the valley, with concrete piers and ramps.
  const center = riverAxis(-5500)
  add(new T.BoxGeometry(288, 3, 16), 0x6a6b68, center, 26, -5500)
  for (const side of [-1, 1]) {
    const z = -5500 + side * 7.7
    for (const h of [28, 42]) add(new T.BoxGeometry(148, 1.3, 1.3), 0x87432a, center, h, z)
    for (let i = 0; i < 12; i++) {
      const strut = new T.BoxGeometry(1.3, 19, 1.3)
      strut.rotateZ(i % 2 ? 0.71 : -0.71)
      add(strut, 0xb4643d, center - 66 + i * 12, 35, z)
    }
    for (let i = 1; i <= 3; i++)
      add(new T.BoxGeometry(4, 8, 13), 0x807d72, center + side * i * 55, 23, -5500)
    const ramp = new T.BoxGeometry(34, 2, 16)
    ramp.rotateZ(-0.22 * side)
    add(ramp, 0x727471, center + side * 160, 22.9, -5500)
  }
  const merged = mergeGeometries(parts)
  root.add(new T.Mesh(merged, new T.MeshLambertMaterial({ vertexColors: true })))
}
