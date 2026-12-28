import * as T from 'three'
import { hash, noise, riverAxis, terrainHeight } from './height'
import { createVillage, lots } from './village'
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
  g.fillRect(riverAxis(-5500) - 230.5, -5507, 461, 14)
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
  const village = createVillage()
  root.add(village.root)
  return { setDay: village.setDay }
}

// One metre per texel across the village. This local map shares the terrain
// triangles, so paths and road edges cannot float when the tile LOD changes.
export function streetMap() {
  const { g, tex } = surface(256, 2304)
  tex.flipY = false
  g.translate(608, 944)
  for (const { i, x, z, w, d } of lots()) {
    const street = -552 + 70 * Math.floor((i % 6) / 2)
    const side = Math.sign(x - street)
    g.fillStyle = ['#7b964f', '#627f43', '#839257', '#577645'][i % 4]
    g.fillRect(street + side * 5, z - 15, side * 29, 30)
    g.fillStyle = '#374d2a'
    g.fillRect(street + side * 33, z - 15, side * 1.4, 30)
    g.fillRect(street + side * 10, z - 15, side * 24, 1.3)
    g.fillStyle = '#b8ad96'
    g.fillRect(street, z - 1.6, x - street, 3.2)
    g.fillStyle = '#14261390'
    g.fillRect(x - w * 0.5 + 3, z - d * 0.5 + 3, w + 4, d + 3)
  }
  for (const [width, ink] of [
    [11, '#afa996'],
    [8, '#505356'],
  ] as const) {
    g.fillStyle = ink
    for (const x of [-552, -482, -412]) g.fillRect(x - width / 2, -905, width, 2230)
    for (let i = 0; i < 11; i++) g.fillRect(-573, -900 + i * 222 - width / 2, 186, width)
    g.fillRect(-412, 689 - width / 2, 60, width)
  }
  for (const x of [-552, -482, -412]) {
    g.fillStyle = '#d2ccae'
    for (let z = -892; z < 1315; z += 12)
      if ((z + 900) % 222 > 9 && (z + 900) % 222 < 211) g.fillRect(x - 0.36, z, 0.72, 5)
  }
  return tex
}
