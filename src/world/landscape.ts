import * as T from 'three'
import { terrainHeight } from './height'
import { surfacePaint } from './valleyPlan'
import { createVillage, lots } from './village'
import { surface } from '../cockpit/displays'

// Roads, mown strips and gravel of the airfield, two metres per texel. Row 0
// is z = -1664 m, the left edge x = -640 m. Alpha blends into the ground of
// valleyGround.glsl, so there is no coplanar overlay geometry.
export function airfieldMap() {
  const { g, tex } = surface(512, 1600)
  tex.flipY = false
  g.setTransform(0.5, 0, 0, 0.5, 320, 832)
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
  return tex
}

// Crops and water for the dust and spray of a low pass, never drawn on screen.
// 2048 x 21504 m around x = 0, row 0 is z = 7680 m, as `trainingSurface` reads it.
export function surfaceCanvas() {
  const width = 128,
    height = 1344
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const g = canvas.getContext('2d')!
  const pixels = g.createImageData(width, height)
  for (let j = 0, n = 0; j < height; j++)
    for (let i = 0; i < width; i++, n += 4) {
      const x = (i + 0.5) * 16 - 1024,
        z = 7680 - (j + 0.5) * 16
      const ink = surfacePaint(x, z, terrainHeight(x, z))
      if (ink) pixels.data.set(ink, n)
    }
  g.putImageData(pixels, 0, 0)
  return canvas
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
